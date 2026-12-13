create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'learner' check (role in ('learner','admin')),
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  description text,
  topic text not null,
  level text,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  lesson_count integer not null default 0 check (lesson_count >= 0),
  learning_outcomes text[] not null default '{}',
  featured boolean not null default false,
  published boolean not null default false,
  price integer not null check (price > 0),
  currency text not null default 'usd' check (currency = lower(currency)),
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  sort_order integer not null default 0 check (sort_order >= 0),
  content text,
  media_path text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id),
  course_id uuid not null references public.courses(id),
  amount integer not null check (amount >= 0),
  currency text not null check (currency = lower(currency)),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id),
  course_id uuid not null references public.courses(id),
  source_order_id uuid references public.orders(id),
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now(),
  unique (learner_id, course_id)
);

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed boolean not null default false,
  progress integer not null default 0 check (progress between 0 and 100),
  updated_at timestamptz not null default now(),
  unique (learner_id, lesson_id)
);

create table if not exists public.stripe_events (
  event_id text primary key,
  processed_at timestamptz not null default now()
);

create index if not exists courses_published_topic_idx on public.courses(published, topic);
create index if not exists lessons_course_order_idx on public.lessons(course_id, sort_order);
create index if not exists orders_learner_status_idx on public.orders(learner_id, status);
create index if not exists enrollments_learner_status_idx on public.enrollments(learner_id, status);
create index if not exists lesson_progress_learner_idx on public.lesson_progress(learner_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and account_status = 'active'
  );
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

create or replace function public.refresh_course_lesson_count()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_course_id uuid;
begin
  if tg_op = 'DELETE' then
    target_course_id := old.course_id;
  else
    target_course_id := new.course_id;
  end if;

  update public.courses
  set lesson_count = (
    select count(*) from public.lessons
    where course_id = target_course_id and published
  )
  where id = target_course_id;

  if tg_op = 'UPDATE' and old.course_id <> new.course_id then
    update public.courses
    set lesson_count = (
      select count(*) from public.lessons
      where course_id = old.course_id and published
    )
    where id = old.course_id;
  end if;

  return null;
end;
$$;

drop trigger if exists refresh_lesson_count on public.lessons;
create trigger refresh_lesson_count
after insert or update or delete on public.lessons
for each row execute procedure public.refresh_course_lesson_count();

create or replace function public.complete_stripe_checkout(
  p_event_id text,
  p_order_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_learner_id uuid,
  p_course_id uuid,
  p_amount integer,
  p_currency text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_order public.orders%rowtype;
begin
  insert into public.stripe_events (event_id)
  values (p_event_id)
  on conflict do nothing;

  if not found then
    return;
  end if;

  select * into existing_order
  from public.orders
  where id = p_order_id
  for update;

  if not found
    or existing_order.learner_id <> p_learner_id
    or existing_order.course_id <> p_course_id
    or existing_order.stripe_checkout_session_id <> p_session_id
    or existing_order.amount <> p_amount
    or existing_order.currency <> lower(p_currency)
  then
    raise exception 'Checkout details do not match the pending order';
  end if;

  if existing_order.status = 'paid' then
    return;
  end if;

  update public.orders
  set status = 'paid',
      stripe_payment_intent_id = p_payment_intent_id,
      updated_at = now()
  where id = p_order_id;

  insert into public.enrollments (learner_id, course_id, source_order_id)
  values (p_learner_id, p_course_id, p_order_id)
  on conflict (learner_id, course_id)
  do update set status = 'active', source_order_id = excluded.source_order_id;
end;
$$;

create or replace function public.admin_sales_summary()
returns table (sale_day date, total_amount bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return query
  select (o.created_at at time zone 'UTC')::date as sale_day,
         sum(o.amount)::bigint as total_amount
  from public.orders o
  where o.status = 'paid'
    and o.created_at >= ((date_trunc('day', now() at time zone 'UTC') - interval '6 days') at time zone 'UTC')
  group by (o.created_at at time zone 'UTC')::date;
end;
$$;

revoke all on function public.complete_stripe_checkout(text, uuid, text, text, uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.complete_stripe_checkout(text, uuid, text, text, uuid, uuid, integer, text) to service_role;
revoke all on function public.admin_sales_summary() from public, anon;
grant execute on function public.admin_sales_summary() to authenticated;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.orders enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.stripe_events enable row level security;

create policy "Users read own profile" on public.profiles
for select to authenticated
using (auth.uid() = id or public.is_admin());

create policy "Admins update profiles" on public.profiles
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Anyone reads published courses" on public.courses
for select to anon, authenticated
using (published or public.is_admin());

create policy "Admins manage courses" on public.courses
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Enrolled learners and admins read lessons" on public.lessons
for select to authenticated
using (
  public.is_admin()
  or (
    published
    and exists (
      select 1 from public.enrollments e
      where e.learner_id = auth.uid()
        and e.course_id = lessons.course_id
        and e.status = 'active'
    )
  )
);

create policy "Admins manage lessons" on public.lessons
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Learners and admins read orders" on public.orders
for select to authenticated
using (learner_id = auth.uid() or public.is_admin());

create policy "Learners and admins read enrollments" on public.enrollments
for select to authenticated
using (learner_id = auth.uid() or public.is_admin());

create policy "Enrolled learners manage own progress" on public.lesson_progress
for all to authenticated
using (
  learner_id = auth.uid()
  and exists (
    select 1 from public.enrollments e
    join public.lessons l on l.course_id = e.course_id
    where e.learner_id = auth.uid()
      and e.status = 'active'
      and l.id = lesson_progress.lesson_id
  )
)
with check (
  learner_id = auth.uid()
  and exists (
    select 1 from public.enrollments e
    join public.lessons l on l.course_id = e.course_id
    where e.learner_id = auth.uid()
      and e.status = 'active'
      and l.id = lesson_progress.lesson_id
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('catalog-media','catalog-media',true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('learning-media','learning-media',false, 209715200, array['video/mp4','video/webm','audio/mpeg','audio/mp3','application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Public reads catalog media" on storage.objects
for select to anon, authenticated
using (bucket_id = 'catalog-media');

create policy "Admins manage catalog media" on storage.objects
for all to authenticated
using (bucket_id = 'catalog-media' and public.is_admin())
with check (bucket_id = 'catalog-media' and public.is_admin());

create policy "Enrolled learners read learning media" on storage.objects
for select to authenticated
using (
  bucket_id = 'learning-media'
  and (
    public.is_admin()
    or exists (
      select 1 from public.enrollments e
      where e.learner_id = auth.uid()
        and e.status = 'active'
        and e.course_id::text = (storage.foldername(name))[1]
    )
  )
);

create policy "Admins manage learning media" on storage.objects
for all to authenticated
using (bucket_id = 'learning-media' and public.is_admin())
with check (bucket_id = 'learning-media' and public.is_admin());
