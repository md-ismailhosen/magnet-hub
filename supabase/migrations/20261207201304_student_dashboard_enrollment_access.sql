alter table public.course_enrollments
  add column if not exists learner_id uuid references auth.users(id) on delete set null;

drop policy if exists "Anyone submits course enrollment" on public.course_enrollments;
create policy "Anyone submits course enrollment"
on public.course_enrollments
for insert
to anon, authenticated
with check (
  status = 'pending'
  and (learner_id is null or learner_id = auth.uid())
);

create policy "Learners read own course enrollments"
on public.course_enrollments
for select
to authenticated
using (learner_id = auth.uid());

create or replace function public.grant_manual_course_enrollment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved'
    and (tg_op = 'INSERT' or old.status is distinct from new.status)
    and new.learner_id is not null
    and new.course_id is not null
  then
    insert into public.enrollments (learner_id, course_id, status)
    values (new.learner_id, new.course_id, 'active')
    on conflict (learner_id, course_id)
    do update set status = 'active';
  end if;
  return new;
end;
$$;

drop trigger if exists grant_manual_course_enrollment on public.course_enrollments;
create trigger grant_manual_course_enrollment
after insert or update of status on public.course_enrollments
for each row
execute function public.grant_manual_course_enrollment();
