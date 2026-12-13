create table if not exists public.student_courses (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  enrollment_id uuid not null unique references public.enrollments(id) on delete cascade,
  status text not null check (status in ('active', 'revoked')),
  enrolled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (learner_id, course_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid references auth.users(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  course_enrollment_id uuid unique references public.course_enrollments(id) on delete cascade,
  order_id uuid unique references public.orders(id) on delete cascade,
  provider text not null check (provider in ('bkash', 'nagad', 'rocket', 'stripe')),
  transaction_reference text,
  screenshot_path text,
  amount integer not null check (amount >= 0),
  currency text not null check (currency ~ '^[a-z]{3}$'),
  status text not null check (status in ('pending', 'approved', 'rejected', 'failed', 'refunded')),
  admin_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_source_check check (
    (course_enrollment_id is not null and order_id is null)
    or (course_enrollment_id is null and order_id is not null)
  )
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid references auth.users(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  student_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.blog_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.blog_categories (name, slug)
select distinct p.category,
       coalesce(nullif(trim(both '-' from regexp_replace(lower(p.category), '[^a-z0-9]+', '-', 'g')), ''), 'category')
         || '-' || left(md5(p.category), 8)
from public.blog_posts p
where p.category is not null
on conflict (name) do nothing;

alter table public.blog_posts
  add constraint blog_posts_category_fkey
  foreign key (category) references public.blog_categories(name)
  on update cascade on delete restrict;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null default 'general'
    check (notification_type in ('general', 'course', 'payment', 'account')),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.lessons
  add column if not exists module_id uuid,
  add column if not exists updated_at timestamptz not null default now();

alter table public.enrollments
  add column if not exists updated_at timestamptz not null default now();

alter table public.course_modules
  add constraint course_modules_id_course_key unique (id, course_id);

alter table public.lessons
  add constraint lessons_module_course_fkey
  foreign key (module_id, course_id)
  references public.course_modules(id, course_id);

create index if not exists student_courses_learner_status_idx
  on public.student_courses(learner_id, status);
create index if not exists payments_learner_created_idx
  on public.payments(learner_id, created_at desc);
create index if not exists payments_status_created_idx
  on public.payments(status, created_at desc);
create index if not exists reviews_course_status_created_idx
  on public.reviews(course_id, status, created_at desc);
create index if not exists notifications_learner_created_idx
  on public.notifications(learner_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications(learner_id, created_at desc)
  where read_at is null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.sync_student_course()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.student_courses where enrollment_id = old.id;
    return old;
  end if;

  if tg_op = 'UPDATE'
    and (old.learner_id, old.course_id) is distinct from (new.learner_id, new.course_id)
  then
    delete from public.student_courses where enrollment_id = old.id;
  end if;

  insert into public.student_courses (learner_id, course_id, enrollment_id, status, enrolled_at)
  values (new.learner_id, new.course_id, new.id, new.status, new.created_at)
  on conflict (learner_id, course_id)
  do update set enrollment_id = excluded.enrollment_id,
                status = excluded.status,
                updated_at = now();
  return new;
end;
$$;

create or replace function public.sync_manual_payment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.payments (
    learner_id, course_id, course_enrollment_id, provider, transaction_reference,
    screenshot_path, amount, currency, status, admin_notes, reviewed_by,
    reviewed_at, created_at, updated_at
  )
  values (
    new.learner_id, new.course_id, new.id, lower(new.payment_method), new.transaction_id,
    new.payment_screenshot_path, new.amount, lower(new.currency),
    new.status, new.admin_notes, new.reviewed_by, new.reviewed_at, new.created_at, new.updated_at
  )
  on conflict (course_enrollment_id)
  do update set learner_id = excluded.learner_id,
                course_id = excluded.course_id,
                provider = excluded.provider,
                transaction_reference = excluded.transaction_reference,
                screenshot_path = excluded.screenshot_path,
                amount = excluded.amount,
                currency = excluded.currency,
                status = excluded.status,
                admin_notes = excluded.admin_notes,
                reviewed_by = excluded.reviewed_by,
                reviewed_at = excluded.reviewed_at,
                updated_at = excluded.updated_at;
  return new;
end;
$$;

create or replace function public.sync_stripe_payment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.payments (
    learner_id, course_id, order_id, provider, transaction_reference,
    amount, currency, status, created_at, updated_at
  )
  values (
    new.learner_id, new.course_id, new.id, 'stripe',
    coalesce(new.stripe_payment_intent_id, new.stripe_checkout_session_id),
    new.amount, lower(new.currency),
    case new.status
      when 'paid' then 'approved'
      when 'refunded' then 'refunded'
      when 'failed' then 'failed'
      else 'pending'
    end,
    new.created_at, new.updated_at
  )
  on conflict (order_id)
  do update set learner_id = excluded.learner_id,
                course_id = excluded.course_id,
                transaction_reference = excluded.transaction_reference,
                amount = excluded.amount,
                currency = excluded.currency,
                status = excluded.status,
                updated_at = excluded.updated_at;
  return new;
end;
$$;

create or replace function public.sync_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.reviews where id = old.id;
    return old;
  end if;

  insert into public.reviews (
    id, learner_id, course_id, student_name, rating, body, status,
    admin_notes, created_at, updated_at
  )
  values (
    new.id, new.learner_id, new.course_id, new.student_name, new.rating, new.body,
    new.status, new.admin_notes, new.created_at, new.updated_at
  )
  on conflict (id)
  do update set learner_id = excluded.learner_id,
                course_id = excluded.course_id,
                student_name = excluded.student_name,
                rating = excluded.rating,
                body = excluded.body,
                status = excluded.status,
                admin_notes = excluded.admin_notes,
                updated_at = excluded.updated_at;
  return new;
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id
    and learner_id = (select auth.uid());

  if not found then
    raise exception 'Notification not found' using errcode = 'P0002';
  end if;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists set_courses_updated_at on public.courses;
create trigger set_courses_updated_at before update on public.courses
for each row execute function public.set_updated_at();
drop trigger if exists set_course_modules_updated_at on public.course_modules;
create trigger set_course_modules_updated_at before update on public.course_modules
for each row execute function public.set_updated_at();
drop trigger if exists set_lessons_updated_at on public.lessons;
create trigger set_lessons_updated_at before update on public.lessons
for each row execute function public.set_updated_at();
drop trigger if exists set_enrollments_updated_at on public.enrollments;
create trigger set_enrollments_updated_at before update on public.enrollments
for each row execute function public.set_updated_at();
drop trigger if exists set_course_enrollments_updated_at on public.course_enrollments;
create trigger set_course_enrollments_updated_at before update on public.course_enrollments
for each row execute function public.set_updated_at();
drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at before update on public.orders
for each row execute function public.set_updated_at();
drop trigger if exists set_lesson_progress_updated_at on public.lesson_progress;
create trigger set_lesson_progress_updated_at before update on public.lesson_progress
for each row execute function public.set_updated_at();
drop trigger if exists set_student_courses_updated_at on public.student_courses;
create trigger set_student_courses_updated_at before update on public.student_courses
for each row execute function public.set_updated_at();
drop trigger if exists set_payments_updated_at on public.payments;
create trigger set_payments_updated_at before update on public.payments
for each row execute function public.set_updated_at();
drop trigger if exists set_reviews_updated_at on public.reviews;
create trigger set_reviews_updated_at before update on public.reviews
for each row execute function public.set_updated_at();
drop trigger if exists set_course_reviews_updated_at on public.course_reviews;
create trigger set_course_reviews_updated_at before update on public.course_reviews
for each row execute function public.set_updated_at();
drop trigger if exists set_blog_categories_updated_at on public.blog_categories;
create trigger set_blog_categories_updated_at before update on public.blog_categories
for each row execute function public.set_updated_at();
drop trigger if exists set_blog_posts_updated_at on public.blog_posts;
create trigger set_blog_posts_updated_at before update on public.blog_posts
for each row execute function public.set_updated_at();
drop trigger if exists set_notifications_updated_at on public.notifications;
create trigger set_notifications_updated_at before update on public.notifications
for each row execute function public.set_updated_at();
drop trigger if exists set_site_settings_updated_at on public.site_settings;
create trigger set_site_settings_updated_at before update on public.site_settings
for each row execute function public.set_updated_at();

drop trigger if exists sync_student_course_after_enrollment on public.enrollments;
create trigger sync_student_course_after_enrollment
after insert or update or delete on public.enrollments
for each row execute function public.sync_student_course();
drop trigger if exists sync_manual_payment_after_enrollment on public.course_enrollments;
create trigger sync_manual_payment_after_enrollment
after insert or update on public.course_enrollments
for each row execute function public.sync_manual_payment();
drop trigger if exists sync_stripe_payment_after_order on public.orders;
create trigger sync_stripe_payment_after_order
after insert or update on public.orders
for each row execute function public.sync_stripe_payment();
drop trigger if exists sync_review_after_course_review on public.course_reviews;
create trigger sync_review_after_course_review
after insert or update or delete on public.course_reviews
for each row execute function public.sync_review();

insert into public.student_courses (learner_id, course_id, enrollment_id, status, enrolled_at)
select learner_id, course_id, id, status, created_at
from public.enrollments
on conflict (learner_id, course_id)
do update set enrollment_id = excluded.enrollment_id, status = excluded.status;

insert into public.payments (
  learner_id, course_id, course_enrollment_id, provider, transaction_reference,
  screenshot_path, amount, currency, status, admin_notes, reviewed_by,
  reviewed_at, created_at, updated_at
)
select learner_id, course_id, id, lower(payment_method), transaction_id,
       payment_screenshot_path, amount, lower(currency), status, admin_notes,
       reviewed_by, reviewed_at, created_at, updated_at
from public.course_enrollments
on conflict (course_enrollment_id) do nothing;

insert into public.payments (
  learner_id, course_id, order_id, provider, transaction_reference,
  amount, currency, status, created_at, updated_at
)
select learner_id, course_id, id, 'stripe',
       coalesce(stripe_payment_intent_id, stripe_checkout_session_id),
       amount, lower(currency),
       case status when 'paid' then 'approved' when 'refunded' then 'refunded'
         when 'failed' then 'failed' else 'pending' end,
       created_at, updated_at
from public.orders
on conflict (order_id) do nothing;

insert into public.reviews (
  id, learner_id, course_id, student_name, rating, body, status,
  admin_notes, created_at, updated_at
)
select id, learner_id, course_id, student_name, rating, body, status,
       admin_notes, created_at, updated_at
from public.course_reviews
on conflict (id) do nothing;

alter table public.student_courses enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.blog_categories enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Learners read own course enrollments" on public.course_enrollments;
create policy "Learners read own course enrollments"
on public.course_enrollments for select to authenticated
using (learner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Anyone submits course enrollment" on public.course_enrollments;
create policy "Learners submit own course enrollment"
on public.course_enrollments for insert to authenticated
with check (
  learner_id = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and admin_notes is null
  and payment_screenshot_path like (select auth.uid())::text || '/%'
);

drop policy if exists "Admins manage enrollments" on public.enrollments;
create policy "Admins manage enrollments" on public.enrollments
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Learners read own student courses" on public.student_courses
for select to authenticated
using (learner_id = (select auth.uid()) or public.is_admin());

create policy "Learners read own payments" on public.payments
for select to authenticated
using (learner_id = (select auth.uid()) or public.is_admin());

create policy "Anyone reads approved reviews" on public.reviews
for select to anon, authenticated
using (status = 'approved' or learner_id = (select auth.uid()) or public.is_admin());
create policy "Learners submit own course reviews" on public.course_reviews
for insert to authenticated
with check (
  learner_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.enrollments e
    where e.learner_id = (select auth.uid())
      and e.course_id = course_reviews.course_id
      and e.status = 'active'
  )
);

create policy "Anyone reads blog categories" on public.blog_categories
for select to anon, authenticated
using (true);
create policy "Admins manage blog categories" on public.blog_categories
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Learners read own notifications" on public.notifications
for select to authenticated
using (learner_id = (select auth.uid()) or public.is_admin());
create policy "Admins manage notifications" on public.notifications
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

drop policy if exists "Anyone uploads payment screenshots" on storage.objects;
create policy "Learners upload own payment screenshots" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'payment-screenshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Learners delete own payment screenshots" on storage.objects
for delete to authenticated
using (
  bucket_id = 'payment-screenshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.course_enrollments ce
    where ce.learner_id = (select auth.uid())
      and ce.payment_screenshot_path = storage.objects.name
  )
);
