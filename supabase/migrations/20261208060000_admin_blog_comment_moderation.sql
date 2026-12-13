drop policy if exists "Admins manage community post comments" on public.community_post_comments;
create policy "Admins manage community post comments" on public.community_post_comments
for all to authenticated
using (public.is_admin())
with check (public.is_admin());
