alter table public.blog_posts
  add column if not exists image_paths text[] not null default '{}',
  add column if not exists link_title text,
  add column if not exists link_description text,
  add column if not exists link_thumbnail_url text;

update public.blog_posts
set image_paths = array[featured_image_path]
where post_kind = 'community'
  and featured_image_path is not null
  and cardinality(image_paths) = 0;

insert into public.blog_categories (name, slug)
values
  ('Freelancing', 'freelancing'),
  ('CPA Marketing', 'cpa-marketing'),
  ('Affiliate Marketing', 'affiliate-marketing'),
  ('Digital Marketing', 'digital-marketing'),
  ('AI & Automation', 'ai-automation'),
  ('Web Development', 'web-development'),
  ('Programming', 'programming'),
  ('SEO', 'seo'),
  ('Tutorials', 'tutorials'),
  ('Technology', 'technology'),
  ('General Discussion', 'general-discussion')
on conflict (name) do nothing;

drop policy if exists "View published or own community media" on storage.objects;
create policy "View published or own community media" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'community-media'
  and exists (
    select 1 from public.blog_posts
    where (
      featured_image_path = storage.objects.name
      or video_path = storage.objects.name
      or image_paths @> array[storage.objects.name]::text[]
    )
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
    where featured_image_path = storage.objects.name
      or video_path = storage.objects.name
      or image_paths @> array[storage.objects.name]::text[]
  )
);

drop policy if exists "Active members create community posts" on public.blog_posts;
create policy "Active members create community posts" on public.blog_posts
for insert to authenticated
with check (
  author_id = auth.uid()
  and post_kind = 'community'
  and featured = false
  and length(trim(title)) between 1 and 140
  and length(trim(body)) between 1 and 60000
  and cardinality(image_paths) <= 8
  and featured_image_path is not distinct from image_paths[1]
  and not exists (
    select 1 from unnest(image_paths) as paths(path)
    where paths.path not like 'community/' || auth.uid()::text || '/%'
  )
  and (video_path is null or video_path like 'community/' || auth.uid()::text || '/%')
  and (link_url is null or link_url ~* '^https?://')
  and (link_thumbnail_url is null or link_thumbnail_url ~* '^https?://')
  and (link_title is null or length(link_title) <= 200)
  and (link_description is null or length(link_description) <= 500)
  and (link_url is not null or (link_title is null and link_description is null and link_thumbnail_url is null))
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
  and length(trim(body)) between 1 and 60000
  and cardinality(image_paths) <= 8
  and featured_image_path is not distinct from image_paths[1]
  and not exists (
    select 1 from unnest(image_paths) as paths(path)
    where paths.path not like 'community/' || auth.uid()::text || '/%'
  )
  and (video_path is null or video_path like 'community/' || auth.uid()::text || '/%')
  and (link_url is null or link_url ~* '^https?://')
  and (link_thumbnail_url is null or link_thumbnail_url ~* '^https?://')
  and (link_title is null or length(link_title) <= 200)
  and (link_description is null or length(link_description) <= 500)
  and (link_url is not null or (link_title is null and link_description is null and link_thumbnail_url is null))
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);
