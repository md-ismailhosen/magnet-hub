create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  enrollment_reference text not null unique,
  full_name text not null,
  whatsapp_number text not null,
  email text not null,
  course_id uuid references public.courses(id) on delete set null,
  course_title text not null,
  payment_method text not null check (payment_method in ('bKash','Nagad','Rocket')),
  transaction_id text not null,
  payment_screenshot_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_enrollments_status_created_idx
  on public.course_enrollments(status, created_at desc);

create index if not exists course_enrollments_reference_idx
  on public.course_enrollments(enrollment_reference);

alter table public.course_enrollments enable row level security;

create policy "Anyone submits course enrollment"
on public.course_enrollments
for insert
to anon, authenticated
with check (status = 'pending');

create policy "Admins read and manage course enrollments"
on public.course_enrollments
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Anyone uploads payment screenshots"
on storage.objects
for insert
to anon, authenticated
with check (
  bucket_id = 'payment-screenshots'
  and (storage.foldername(name))[1] is not null
);

create policy "Admins read payment screenshots"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'payment-screenshots'
  and public.is_admin()
);

create policy "Admins manage payment screenshots"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'payment-screenshots'
  and public.is_admin()
)
with check (
  bucket_id = 'payment-screenshots'
  and public.is_admin()
);
