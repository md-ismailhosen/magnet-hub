alter table public.blog_posts
  add column if not exists video_path text,
  add column if not exists link_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media',
  'community-media',
  false,
  10485760,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Active members upload community media" on storage.objects;
create policy "Active members upload community media" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = 'community'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);

drop policy if exists "View published or own community media" on storage.objects;
create policy "View published or own community media" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'community-media'
  and exists (
    select 1 from public.blog_posts
    where (featured_image_path = storage.objects.name or video_path = storage.objects.name)
      and (published = true or author_id = auth.uid() or public.is_admin())
  )
);

drop policy if exists "Members delete unused community media" on storage.objects;
create policy "Members delete unused community media" on storage.objects
for delete to authenticated
using (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = 'community'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and not exists (
    select 1 from public.blog_posts
    where featured_image_path = storage.objects.name or video_path = storage.objects.name
  )
);

drop policy if exists "Admins manage community media" on storage.objects;
create policy "Admins manage community media" on storage.objects
for all to authenticated
using (bucket_id = 'community-media' and public.is_admin())
with check (bucket_id = 'community-media' and public.is_admin());

drop policy if exists "Active members create community posts" on public.blog_posts;
create policy "Active members create community posts" on public.blog_posts
for insert to authenticated
with check (
  author_id = auth.uid()
  and post_kind = 'community'
  and featured = false
  and length(trim(title)) between 1 and 140
  and length(trim(body)) between 1 and 10000
  and (link_url is null or link_url ~* '^https?://')
  and (featured_image_path is null or featured_image_path like 'community/' || auth.uid()::text || '/%')
  and (video_path is null or video_path like 'community/' || auth.uid()::text || '/%')
  and (featured_image_path is null or video_path is null)
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);

drop policy if exists "Authors update own community posts" on public.blog_posts;
create policy "Authors update own community posts" on public.blog_posts
for update to authenticated
using (author_id = auth.uid() and post_kind = 'community')
with check (
  author_id = auth.uid()
  and post_kind = 'community'
  and featured = false
  and length(trim(title)) between 1 and 140
  and length(trim(body)) between 1 and 10000
  and (link_url is null or link_url ~* '^https?://')
  and (featured_image_path is null or featured_image_path like 'community/' || auth.uid()::text || '/%')
  and (video_path is null or video_path like 'community/' || auth.uid()::text || '/%')
  and (featured_image_path is null or video_path is null)
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);
