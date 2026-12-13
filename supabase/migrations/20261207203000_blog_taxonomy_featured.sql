alter table public.blog_posts
  add column if not exists category text not null default 'Learning',
  add column if not exists featured boolean not null default false;

create index if not exists blog_posts_published_featured_idx
  on public.blog_posts(published, featured desc, published_at desc);
