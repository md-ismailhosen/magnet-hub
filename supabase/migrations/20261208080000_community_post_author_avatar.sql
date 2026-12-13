alter table public.posts
  add column if not exists author_avatar_url text
    check (author_avatar_url is null or author_avatar_url ~* '^https?://');

update public.posts as posts
set author_avatar_url = case
  when nullif(trim(users.raw_user_meta_data ->> 'avatar_url'), '') ~* '^https?://'
    then trim(users.raw_user_meta_data ->> 'avatar_url')
  when nullif(trim(users.raw_user_meta_data ->> 'picture'), '') ~* '^https?://'
    then trim(users.raw_user_meta_data ->> 'picture')
  else null
end
from auth.users as users
where posts.author_id = users.id
  and posts.post_kind = 'community'
  and posts.author_avatar_url is null;
