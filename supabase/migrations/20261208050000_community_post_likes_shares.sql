alter table public.blog_posts
  add column if not exists likes_count integer not null default 0 check (likes_count >= 0),
  add column if not exists shares_count integer not null default 0 check (shares_count >= 0);

create table if not exists public.community_post_likes (
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_post_shares (
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.community_post_likes enable row level security;
alter table public.community_post_shares enable row level security;

grant select on public.community_post_likes to authenticated;
grant insert, delete on public.community_post_likes to authenticated;
grant select, insert on public.community_post_shares to authenticated;

drop policy if exists "Members read own post likes" on public.community_post_likes;
create policy "Members read own post likes" on public.community_post_likes
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Active members like published posts" on public.community_post_likes;
create policy "Active members like published posts" on public.community_post_likes
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

drop policy if exists "Members unlike own posts" on public.community_post_likes;
create policy "Members unlike own posts" on public.community_post_likes
for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Members read own post shares" on public.community_post_shares;
create policy "Members read own post shares" on public.community_post_shares
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Active members share published posts" on public.community_post_shares;
create policy "Active members share published posts" on public.community_post_shares
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  )
  and exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

create or replace function public.update_community_post_like_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    update public.blog_posts set likes_count = likes_count + 1 where id = new.post_id;
    return new;
  end if;
  update public.blog_posts set likes_count = greatest(0, likes_count - 1) where id = old.post_id;
  return old;
end;
$$;

create or replace function public.update_community_post_share_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.blog_posts set shares_count = shares_count + 1 where id = new.post_id;
  return new;
end;
$$;

drop trigger if exists update_community_post_like_count on public.community_post_likes;
create trigger update_community_post_like_count
after insert or delete on public.community_post_likes
for each row execute function public.update_community_post_like_count();

drop trigger if exists update_community_post_share_count on public.community_post_shares;
create trigger update_community_post_share_count
after insert on public.community_post_shares
for each row execute function public.update_community_post_share_count();
