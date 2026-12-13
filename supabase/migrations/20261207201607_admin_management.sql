alter table public.course_enrollments
  add column if not exists amount integer not null default 0 check (amount >= 0),
  add column if not exists currency text not null default 'usd' check (currency = lower(currency)),
  add column if not exists admin_notes text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.profiles
  add column if not exists email text;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    new.email
  )
  on conflict (id) do update
  set email = excluded.email,
      display_name = coalesce(excluded.display_name, profiles.display_name);
  return new;
end;
$$;

drop trigger if exists sync_profile_after_auth_change on auth.users;
drop trigger if exists create_profile_after_signup on auth.users;
create trigger sync_profile_after_auth_change
after insert or update of email, raw_user_meta_data on auth.users
for each row execute function public.create_profile_for_new_user();

update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and p.email is distinct from u.email;

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  body text not null default '',
  featured_image_path text,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid references auth.users(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  student_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id text primary key default 'site' check (id = 'site'),
  brand_name text not null default 'MagnetHub',
  logo_path text,
  contact_email text not null default '',
  contact_phone text not null default '',
  whatsapp_number text not null default '',
  telegram_url text not null default '',
  facebook_url text not null default '',
  instagram_url text not null default '',
  youtube_url text not null default '',
  bkash_number text not null default '',
  nagad_number text not null default '',
  rocket_number text not null default '',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.blog_posts enable row level security;
alter table public.course_reviews enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "Anyone reads published blog posts" on public.blog_posts;
create policy "Anyone reads published blog posts" on public.blog_posts
for select to anon, authenticated
using (published or public.is_admin());

drop policy if exists "Admins manage blog posts" on public.blog_posts;
create policy "Admins manage blog posts" on public.blog_posts
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Anyone reads approved course reviews" on public.course_reviews;
create policy "Anyone reads approved course reviews" on public.course_reviews
for select to anon, authenticated
using (status = 'approved' or public.is_admin());

drop policy if exists "Admins manage course reviews" on public.course_reviews;
create policy "Admins manage course reviews" on public.course_reviews
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Anyone reads site settings" on public.site_settings;
create policy "Anyone reads site settings" on public.site_settings
for select to anon, authenticated
using (true);

drop policy if exists "Admins manage site settings" on public.site_settings;
create policy "Admins manage site settings" on public.site_settings
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

insert into public.site_settings (id)
values ('site')
on conflict (id) do nothing;

create index if not exists course_enrollments_status_created_idx
  on public.course_enrollments(status, created_at desc);
create index if not exists course_reviews_status_created_idx
  on public.course_reviews(status, created_at desc);
create index if not exists blog_posts_published_created_idx
  on public.blog_posts(published, published_at desc);

create or replace function public.grant_manual_course_enrollment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.learner_id is not null and new.course_id is not null then
    if new.status = 'approved' then
      insert into public.enrollments (learner_id, course_id, status)
      values (new.learner_id, new.course_id, 'active')
      on conflict (learner_id, course_id)
      do update set status = 'active';
    elsif tg_op = 'UPDATE' and old.status = 'approved' then
      update public.enrollments e
      set status = 'revoked'
      where e.learner_id = old.learner_id
        and e.course_id = old.course_id
        and e.source_order_id is null
        and not exists (
          select 1
          from public.course_enrollments ce
          where ce.learner_id = old.learner_id
            and ce.course_id = old.course_id
            and ce.id <> new.id
            and ce.status = 'approved'
        );
    end if;
  end if;
  return new;
end;
$$;
