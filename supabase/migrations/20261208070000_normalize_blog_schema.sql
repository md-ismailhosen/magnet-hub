create table if not exists public.post_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  title text not null,
  content text not null default '',
  category_id uuid references public.post_categories(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'published')),
  slug text not null unique,
  excerpt text,
  featured boolean not null default false,
  post_kind text not null default 'article' check (post_kind in ('article', 'community')),
  author_name text,
  link_url text,
  link_title text,
  link_description text,
  link_thumbnail_url text,
  likes_count integer not null default 0 check (likes_count >= 0),
  shares_count integer not null default 0 check (shares_count >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_link_url_check check (link_url is null or link_url ~* '^https?://'),
  constraint posts_link_thumbnail_url_check check (link_thumbnail_url is null or link_thumbnail_url ~* '^https?://'),
  constraint posts_link_title_length_check check (link_title is null or length(link_title) <= 200),
  constraint posts_link_description_length_check check (link_description is null or length(link_description) <= 500),
  constraint posts_link_metadata_check check (
    link_url is not null or (link_title is null and link_description is null and link_thumbnail_url is null)
  )
);

create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  media_url text not null check (length(trim(media_url)) > 0),
  media_type text not null check (media_type in ('image', 'video')),
  display_order integer not null default 0 check (display_order >= 0),
  storage_bucket text not null check (storage_bucket in ('catalog-media', 'community-media', 'post-media')),
  created_at timestamptz not null default now(),
  unique (post_id, media_url)
);

create table if not exists public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_comment_id uuid references public.post_comments(id) on delete set null deferrable initially deferred,
  content text not null check (length(trim(content)) between 1 and 2000),
  author_name text not null,
  author_avatar_url text check (author_avatar_url is null or author_avatar_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.post_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

create table if not exists public.saved_posts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.post_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-media',
  'post-media',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins manage post media objects" on storage.objects;
create policy "Admins manage post media objects" on storage.objects
for all to authenticated
using (bucket_id = 'post-media' and public.is_admin())
with check (bucket_id = 'post-media' and public.is_admin());

drop policy if exists "Read post media for visible posts" on storage.objects;
create policy "Read post media for visible posts" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'post-media'
  and exists (
    select 1
    from public.post_media media
    join public.posts on posts.id = media.post_id
    where media.storage_bucket = storage.objects.bucket_id
      and media.media_url = storage.objects.name
      and (posts.status = 'published' or posts.author_id = auth.uid() or public.is_admin())
  )
);

create index if not exists posts_status_published_idx
  on public.posts(status, published_at desc);
create index if not exists posts_author_created_idx
  on public.posts(author_id, created_at desc);
create index if not exists posts_category_created_idx
  on public.posts(category_id, created_at desc);
create index if not exists post_media_order_idx
  on public.post_media(post_id, display_order, created_at);
create index if not exists post_likes_user_created_idx
  on public.post_likes(user_id, created_at desc);
create index if not exists post_comments_thread_idx
  on public.post_comments(post_id, parent_comment_id, created_at);
create index if not exists post_comments_user_created_idx
  on public.post_comments(user_id, created_at desc);
create index if not exists post_comment_likes_user_idx
  on public.post_comment_likes(user_id, comment_id);
create index if not exists saved_posts_user_created_idx
  on public.saved_posts(user_id, created_at desc);
create index if not exists post_shares_user_created_idx
  on public.post_shares(user_id, created_at desc);

alter table public.post_categories enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_comment_likes enable row level security;
alter table public.saved_posts enable row level security;
alter table public.post_shares enable row level security;

grant select on public.post_categories to anon, authenticated;
grant insert, update, delete on public.post_categories to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant select on public.post_media to anon, authenticated;
grant insert, update, delete on public.post_media to authenticated;
grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, update, delete on public.post_comments to authenticated;
grant select, insert, delete on public.post_comment_likes to authenticated;
grant select, insert, delete on public.saved_posts to authenticated;
grant select, insert on public.post_shares to authenticated;

drop policy if exists "Public reads blog categories" on public.post_categories;
create policy "Public reads blog categories" on public.post_categories
for select to anon, authenticated
using (true);

drop policy if exists "Admins manage post categories" on public.post_categories;
create policy "Admins manage post categories" on public.post_categories
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Read published or owned posts" on public.posts;
create policy "Read published or owned posts" on public.posts
for select to anon, authenticated
using (status = 'published' or author_id = auth.uid() or public.is_admin());

drop policy if exists "Authorized authors create posts" on public.posts;
create policy "Authorized authors create posts" on public.posts
for insert to authenticated
with check (
  author_id = auth.uid()
  and post_kind = 'community'
  and featured = false
  and length(trim(title)) between 1 and 140
  and length(trim(content)) between 1 and 60000
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'learner' and account_status = 'active'
  )
);

drop policy if exists "Authors update own posts" on public.posts;
create policy "Authors update own posts" on public.posts
for update to authenticated
using (
  author_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'learner' and account_status = 'active'
  )
)
with check (
  author_id = auth.uid()
  and length(trim(title)) between 1 and 140
  and length(trim(content)) between 1 and 60000
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'learner' and account_status = 'active'
  )
);

drop policy if exists "Authors delete own posts" on public.posts;
create policy "Authors delete own posts" on public.posts
for delete to authenticated
using (author_id = auth.uid());

drop policy if exists "Admins manage all posts" on public.posts;
create policy "Admins manage all posts" on public.posts
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Read media for visible posts" on public.post_media;
create policy "Read media for visible posts" on public.post_media
for select to anon, authenticated
using (
  exists (
    select 1 from public.posts
    where id = post_id
      and (status = 'published' or author_id = auth.uid() or public.is_admin())
  )
);

drop policy if exists "Authors manage own community post media" on public.post_media;
create policy "Authors manage own community post media" on public.post_media
for all to authenticated
using (
  storage_bucket = 'community-media'
  and media_url like 'community/' || auth.uid()::text || '/%'
  and exists (
    select 1 from public.posts
    where id = post_id and author_id = auth.uid() and post_kind = 'community'
  )
)
with check (
  storage_bucket = 'community-media'
  and media_url like 'community/' || auth.uid()::text || '/%'
  and exists (
    select 1 from public.posts
    where id = post_id and author_id = auth.uid() and post_kind = 'community'
  )
);

drop policy if exists "Admins manage all post media" on public.post_media;
create policy "Admins manage all post media" on public.post_media
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Users read own post likes" on public.post_likes;
create policy "Users read own post likes" on public.post_likes
for select to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Active users like published posts" on public.post_likes;
create policy "Active users like published posts" on public.post_likes
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.posts
    where id = post_id and status = 'published'
  )
);

drop policy if exists "Users unlike own posts" on public.post_likes;
create policy "Users unlike own posts" on public.post_likes
for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Read comments on visible posts" on public.post_comments;
create policy "Read comments on visible posts" on public.post_comments
for select to anon, authenticated
using (
  exists (
    select 1 from public.posts
    where id = post_id
      and (status = 'published' or author_id = auth.uid() or public.is_admin())
  )
);

drop policy if exists "Active users comment on published posts" on public.post_comments;
create policy "Active users comment on published posts" on public.post_comments
for insert to authenticated
with check (
  user_id = auth.uid()
  and length(trim(content)) between 1 and 2000
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.posts
    where id = post_id and status = 'published'
  )
);

drop policy if exists "Authors update own comments" on public.post_comments;
create policy "Authors update own comments" on public.post_comments
for update to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and length(trim(content)) between 1 and 2000
  and exists (
    select 1 from public.posts
    where id = post_id and status = 'published'
  )
);

drop policy if exists "Authors delete own comments" on public.post_comments;
create policy "Authors delete own comments" on public.post_comments
for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins manage all comments" on public.post_comments;
create policy "Admins manage all comments" on public.post_comments
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Read likes on published post comments" on public.post_comment_likes;
create policy "Read likes on published post comments" on public.post_comment_likes
for select to anon, authenticated
using (
  exists (
    select 1 from public.post_comments comments
    join public.posts on posts.id = comments.post_id
    where comments.id = comment_id and posts.status = 'published'
  )
  or user_id = auth.uid()
  or public.is_admin()
);

drop policy if exists "Active users like comments" on public.post_comment_likes;
create policy "Active users like comments" on public.post_comment_likes
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1
    from public.post_comments comments
    join public.posts on posts.id = comments.post_id
    where comments.id = comment_id and posts.status = 'published'
  )
);

drop policy if exists "Users remove own comment likes" on public.post_comment_likes;
create policy "Users remove own comment likes" on public.post_comment_likes
for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Users read own saved posts" on public.saved_posts;
create policy "Users read own saved posts" on public.saved_posts
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Users save published posts" on public.saved_posts;
create policy "Users save published posts" on public.saved_posts
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.posts
    where id = post_id and status = 'published'
  )
);

drop policy if exists "Users remove own saved posts" on public.saved_posts;
create policy "Users remove own saved posts" on public.saved_posts
for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Users read own post shares" on public.post_shares;
create policy "Users read own post shares" on public.post_shares
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Active users share published posts" on public.post_shares;
create policy "Active users share published posts" on public.post_shares
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.posts
    where id = post_id and status = 'published'
  )
);

create or replace function public.validate_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  parent_post_id uuid;
begin
  if tg_op = 'UPDATE' and (
    new.user_id is distinct from old.user_id
    or new.post_id is distinct from old.post_id
  ) then
    raise exception 'Comment ownership and post cannot be changed.';
  end if;

  select coalesce(nullif(trim(display_name), ''), 'MagnetHub member')
  into new.author_name
  from public.profiles
  where id = new.user_id;
  new.author_name := coalesce(new.author_name, 'MagnetHub member');

  if new.parent_comment_id is not null then
    select post_id into parent_post_id
    from public.post_comments
    where id = new.parent_comment_id;
    if parent_post_id is distinct from new.post_id then
      raise exception 'A reply must belong to the same post as its parent comment.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.protect_post_author_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    if tg_op = 'UPDATE' and (
      new.author_id is distinct from old.author_id
      or new.post_kind is distinct from old.post_kind
      or new.featured is distinct from old.featured
    ) then
      raise exception 'Only administrators can change post ownership, kind, or featured status.';
    end if;

    if new.author_id = auth.uid() then
      select coalesce(nullif(trim(display_name), ''), 'MagnetHub member')
      into new.author_name
      from public.profiles
      where id = auth.uid();
      new.author_name := coalesce(new.author_name, 'MagnetHub member');
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.update_post_like_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set likes_count = likes_count + 1 where id = new.post_id;
    return new;
  end if;
  update public.posts set likes_count = greatest(0, likes_count - 1) where id = old.post_id;
  return old;
end;
$$;

create or replace function public.update_post_share_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.posts set shares_count = shares_count + 1 where id = new.post_id;
  return new;
end;
$$;

insert into public.post_categories (id, name, slug, created_at, updated_at)
select id, name, slug, created_at, updated_at
from public.blog_categories
on conflict (id) do nothing;

insert into public.posts (
  id, author_id, title, content, category_id, status, slug, excerpt, featured,
  post_kind, author_name, link_url, link_title, link_description, link_thumbnail_url,
  likes_count, shares_count, published_at, created_at, updated_at
)
select
  legacy.id,
  legacy.author_id,
  legacy.title,
  legacy.body,
  categories.id,
  case when legacy.published then 'published' else 'draft' end,
  legacy.slug,
  legacy.excerpt,
  legacy.featured,
  legacy.post_kind,
  legacy.author_name,
  legacy.link_url,
  legacy.link_title,
  legacy.link_description,
  legacy.link_thumbnail_url,
  legacy.likes_count,
  legacy.shares_count,
  legacy.published_at,
  legacy.created_at,
  legacy.updated_at
from public.blog_posts legacy
left join public.post_categories categories on categories.name = legacy.category
on conflict (id) do nothing;

with legacy_media as (
  select
    legacy.id as post_id,
    media.path as media_url,
    media.display_order::integer as display_order,
    case
      when lower(media.path) ~ '\.(mp4|webm)$' then 'video'
      else 'image'
    end as media_type,
    case
      when media.path like 'community/%' then 'community-media'
      else 'catalog-media'
    end as storage_bucket
  from public.blog_posts legacy
  cross join lateral (
    select paths.path, paths.ordinality as display_order
    from unnest(coalesce(legacy.image_paths, '{}'::text[])) with ordinality as paths(path, ordinality)
    union all
    select legacy.featured_image_path, 1::bigint
    where legacy.featured_image_path is not null
      and not (coalesce(legacy.image_paths, '{}'::text[]) @> array[legacy.featured_image_path])
    union all
    select legacy.video_path, coalesce(cardinality(legacy.image_paths), 0)::bigint + 1
    where legacy.video_path is not null
  ) media
)
insert into public.post_media (post_id, media_url, media_type, display_order, storage_bucket)
select distinct on (post_id, media_url)
  post_id, media_url, media_type, display_order, storage_bucket
from legacy_media
order by post_id, media_url, display_order
on conflict (post_id, media_url) do nothing;

insert into public.post_likes (post_id, user_id, created_at)
select post_id, user_id, created_at
from public.community_post_likes
on conflict (post_id, user_id) do nothing;

insert into public.post_comments (
  id, post_id, user_id, parent_comment_id, content, author_name, author_avatar_url, created_at, updated_at
)
select
  id, post_id, author_id, parent_id, body, author_name, author_avatar_url, created_at, updated_at
from public.community_post_comments
on conflict (id) do nothing;

create trigger validate_post_comment
before insert or update on public.post_comments
for each row execute function public.validate_post_comment();

create trigger set_post_comments_updated_at
before update on public.post_comments
for each row execute function public.set_updated_at();

insert into public.post_comment_likes (comment_id, user_id, created_at)
select comment_id, user_id, created_at
from public.community_comment_likes
on conflict (comment_id, user_id) do nothing;

insert into public.saved_posts (post_id, user_id, created_at)
select post_id, user_id, created_at
from public.blog_post_saves
on conflict (post_id, user_id) do nothing;

insert into public.post_shares (post_id, user_id, created_at)
select post_id, user_id, created_at
from public.community_post_shares
on conflict (post_id, user_id) do nothing;

create trigger protect_post_author_fields
before insert or update on public.posts
for each row execute function public.protect_post_author_fields();

create trigger set_posts_updated_at
before update on public.posts
for each row execute function public.set_updated_at();

create trigger set_post_categories_updated_at
before update on public.post_categories
for each row execute function public.set_updated_at();

drop trigger if exists update_community_post_like_count on public.community_post_likes;
drop trigger if exists update_community_post_share_count on public.community_post_shares;
create trigger update_post_like_count
after insert or delete on public.post_likes
for each row execute function public.update_post_like_count();
create trigger update_post_share_count
after insert on public.post_shares
for each row execute function public.update_post_share_count();

drop policy if exists "View published or own community media" on storage.objects;
create policy "View media attached to visible posts" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'community-media'
  and exists (
    select 1
    from public.post_media media
    join public.posts on posts.id = media.post_id
    where media.storage_bucket = storage.objects.bucket_id
      and media.media_url = storage.objects.name
      and (posts.status = 'published' or posts.author_id = auth.uid() or public.is_admin())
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
    select 1 from public.post_media media
    where media.storage_bucket = storage.objects.bucket_id
      and media.media_url = storage.objects.name
  )
);

drop table public.community_comment_likes;
drop table public.community_post_comments;
drop table public.blog_post_saves;
drop table public.community_post_shares;
drop table public.community_post_likes;
drop table public.blog_posts cascade;
drop table public.blog_categories cascade;

drop function if exists public.validate_community_comment_thread();
drop function if exists public.update_community_post_like_count();
drop function if exists public.update_community_post_share_count();
