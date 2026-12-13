alter table public.courses
  add column if not exists slug text,
  add column if not exists discounted_price integer,
  add column if not exists course_format text,
  add column if not exists instructor_name text,
  add column if not exists instructor_bio text,
  add column if not exists instructor_photo_url text,
  add column if not exists instructor_skills text[] not null default '{}',
  add column if not exists requirements text[] not null default '{}',
  add column if not exists target_audience text[] not null default '{}';

update public.courses
set slug = coalesce(
  nullif(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), ''),
  'course'
) || '-' || left(id::text, 8)
where slug is null;

alter table public.courses alter column slug set not null;

create unique index if not exists courses_slug_idx on public.courses(slug);

alter table public.courses
  add constraint courses_discounted_price_check
  check (discounted_price is null or (discounted_price > 0 and discounted_price < price));

create table if not exists public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text,
  lesson_titles text[] not null default '{}',
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_modules_course_order_idx
  on public.course_modules(course_id, sort_order);

alter table public.course_modules enable row level security;

create policy "Anyone reads published course modules" on public.course_modules
for select to anon, authenticated
using (
  exists (
    select 1 from public.courses c
    where c.id = course_modules.course_id and c.published
  )
);

create policy "Admins manage course modules" on public.course_modules
for all to authenticated
using (public.is_admin())
with check (public.is_admin());
