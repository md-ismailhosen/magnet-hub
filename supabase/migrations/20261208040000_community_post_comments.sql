create table if not exists public.community_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (length(trim(author_name)) between 1 and 100),
  author_avatar_url text check (author_avatar_url is null or author_avatar_url ~* '^https?://'),
  parent_id uuid references public.community_post_comments(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_post_comments_post_thread_idx
  on public.community_post_comments(post_id, parent_id, created_at);

create table if not exists public.community_comment_likes (
  comment_id uuid not null references public.community_post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists community_comment_likes_user_comments_idx
  on public.community_comment_likes(user_id, comment_id);

create or replace function public.validate_community_comment_thread()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  parent_post_id uuid;
  profile_name text;
  profile_avatar_url text;
begin
  select
    coalesce(
      nullif(trim(profiles.display_name), ''),
      nullif(trim(users.raw_user_meta_data ->> 'display_name'), ''),
      'MagnetHub member'
    ),
    coalesce(users.raw_user_meta_data ->> 'avatar_url', users.raw_user_meta_data ->> 'picture')
  into profile_name, profile_avatar_url
  from auth.users users
  left join public.profiles profiles on profiles.id = users.id
  where users.id = new.author_id;

  new.author_name := left(profile_name, 100);
  new.author_avatar_url := case
    when profile_avatar_url ~* '^https?://' then profile_avatar_url
    else null
  end;

  if not exists (
    select 1 from public.blog_posts
    where id = new.post_id and published = true
  ) then
    raise exception 'Comments can only be added to published posts.';
  end if;

  if new.parent_id is not null then
    select post_id into parent_post_id
    from public.community_post_comments
    where id = new.parent_id;

    if parent_post_id is distinct from new.post_id then
      raise exception 'A reply must belong to the same post as its parent comment.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists validate_community_comment_thread on public.community_post_comments;
create trigger validate_community_comment_thread
before insert or update on public.community_post_comments
for each row execute function public.validate_community_comment_thread();

alter table public.community_post_comments enable row level security;
alter table public.community_comment_likes enable row level security;

grant select on public.community_post_comments to anon, authenticated;
grant insert, update, delete on public.community_post_comments to authenticated;
grant select on public.community_comment_likes to anon, authenticated;
grant insert, delete on public.community_comment_likes to authenticated;

drop policy if exists "Anyone reads comments on published posts" on public.community_post_comments;
create policy "Anyone reads comments on published posts" on public.community_post_comments
for select to anon, authenticated
using (
  exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

drop policy if exists "Active members comment on published posts" on public.community_post_comments;
create policy "Active members comment on published posts" on public.community_post_comments
for insert to authenticated
with check (
  author_id = auth.uid()
  and length(trim(author_name)) between 1 and 100
  and length(trim(body)) between 1 and 2000
  and (author_avatar_url is null or author_avatar_url ~* '^https?://')
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

drop policy if exists "Authors update own comments" on public.community_post_comments;
create policy "Authors update own comments" on public.community_post_comments
for update to authenticated
using (author_id = auth.uid())
with check (
  author_id = auth.uid()
  and length(trim(author_name)) between 1 and 100
  and length(trim(body)) between 1 and 2000
  and (author_avatar_url is null or author_avatar_url ~* '^https?://')
  and exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

drop policy if exists "Authors delete own comments" on public.community_post_comments;
create policy "Authors delete own comments" on public.community_post_comments
for delete to authenticated
using (author_id = auth.uid());

drop policy if exists "Anyone reads likes on published post comments" on public.community_comment_likes;
create policy "Anyone reads likes on published post comments" on public.community_comment_likes
for select to anon, authenticated
using (
  exists (
    select 1
    from public.community_post_comments comments
    join public.blog_posts posts on posts.id = comments.post_id
    where comments.id = comment_id and posts.published = true
  )
);

drop policy if exists "Members like published post comments" on public.community_comment_likes;
create policy "Members like published post comments" on public.community_comment_likes
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.community_post_comments comments
    join public.blog_posts posts on posts.id = comments.post_id
    join public.profiles profiles on profiles.id = auth.uid()
    where comments.id = comment_id
      and posts.published = true
      and profiles.account_status = 'active'
  )
);

drop policy if exists "Members remove own comment likes" on public.community_comment_likes;
create policy "Members remove own comment likes" on public.community_comment_likes
for delete to authenticated
using (user_id = auth.uid());

drop trigger if exists set_community_post_comments_updated_at on public.community_post_comments;
create trigger set_community_post_comments_updated_at
before update on public.community_post_comments
for each row execute function public.set_updated_at();
