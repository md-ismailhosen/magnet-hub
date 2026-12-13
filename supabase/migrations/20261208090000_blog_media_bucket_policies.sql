insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blog-media',
  'blog-media',
  false,
  10485760,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm']
)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.post_media
  drop constraint if exists post_media_storage_bucket_check;

alter table public.post_media
  add constraint post_media_storage_bucket_check
  check (storage_bucket in ('catalog-media', 'community-media', 'blog-media', 'post-media'));

drop policy if exists "Authors manage own community post media" on public.post_media;
create policy "Authors manage own community post media" on public.post_media
for all to authenticated
using (
  storage_bucket in ('community-media', 'blog-media')
  and media_url like 'community/' || auth.uid()::text || '/%'
  and exists (
    select 1 from public.posts
    where id = post_id and author_id = auth.uid() and post_kind = 'community'
  )
)
with check (
  storage_bucket in ('community-media', 'blog-media')
  and media_url like 'community/' || auth.uid()::text || '/%'
  and exists (
    select 1 from public.posts
    where id = post_id and author_id = auth.uid() and post_kind = 'community'
  )
);

drop policy if exists "Members upload own blog media" on storage.objects;
create policy "Members upload own blog media" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'blog-media'
  and (storage.foldername(name))[1] = 'community'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);

drop policy if exists "Read blog media for visible posts" on storage.objects;
create policy "Read blog media for visible posts" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'blog-media'
  and exists (
    select 1
    from public.post_media media
    join public.posts on posts.id = media.post_id
    where media.storage_bucket = storage.objects.bucket_id
      and media.media_url = storage.objects.name
      and (posts.status = 'published' or posts.author_id = auth.uid() or public.is_admin())
  )
);

drop policy if exists "Members delete unused blog media" on storage.objects;
create policy "Members delete unused blog media" on storage.objects
for delete to authenticated
using (
  bucket_id = 'blog-media'
  and (storage.foldername(name))[1] = 'community'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and not exists (
    select 1 from public.post_media media
    where media.storage_bucket = storage.objects.bucket_id
      and media.media_url = storage.objects.name
  )
);

drop policy if exists "Admins manage blog media" on storage.objects;
create policy "Admins manage blog media" on storage.objects
for all to authenticated
using (bucket_id = 'blog-media' and public.is_admin())
with check (bucket_id = 'blog-media' and public.is_admin());
