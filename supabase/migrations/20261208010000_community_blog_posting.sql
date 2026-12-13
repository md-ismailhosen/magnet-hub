alter table public.blog_posts
  add column if not exists author_id uuid references public.profiles(id) on delete set null,
  add column if not exists author_name text,
  add column if not exists post_kind text not null default 'article'
    check (post_kind in ('article', 'community'));

insert into public.blog_categories (name, slug)
values
  ('Digital Marketing', 'digital-marketing'),
  ('Freelancing', 'freelancing'),
  ('AI & Tools', 'ai-tools'),
  ('Career Growth', 'career-growth')
on conflict do nothing;

create table if not exists public.blog_post_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table public.blog_post_saves enable row level security;

drop policy if exists "Authors read own community drafts" on public.blog_posts;
create policy "Authors read own community drafts" on public.blog_posts
for select to authenticated
using (author_id = auth.uid() and post_kind = 'community');

drop policy if exists "Active members create community posts" on public.blog_posts;
create policy "Active members create community posts" on public.blog_posts
for insert to authenticated
with check (
  author_id = auth.uid()
  and post_kind = 'community'
  and featured = false
  and length(trim(title)) between 1 and 140
  and length(trim(body)) between 1 and 10000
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
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active' and role = 'learner'
  )
);

drop policy if exists "Authors delete own community posts" on public.blog_posts;
create policy "Authors delete own community posts" on public.blog_posts
for delete to authenticated
using (author_id = auth.uid() and post_kind = 'community');

drop policy if exists "Members read own saved blog posts" on public.blog_post_saves;
create policy "Members read own saved blog posts" on public.blog_post_saves
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Members save published blog posts" on public.blog_post_saves;
create policy "Members save published blog posts" on public.blog_post_saves
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.blog_posts
    where id = post_id and published = true
  )
);

drop policy if exists "Members remove own saved blog posts" on public.blog_post_saves;
create policy "Members remove own saved blog posts" on public.blog_post_saves
for delete to authenticated
using (user_id = auth.uid());
