-- Reviewer feedback: notes sent from inside the course
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email text,
  place text,
  reaction text,
  message text not null check (char_length(message) between 1 and 4000),
  created_at timestamptz default now()
);

create or replace function feedback_fill_school() returns trigger language plpgsql as $$
begin
  select school_id into new.school_id from courses where id = new.course_id;
  return new;
end $$;
drop trigger if exists feedback_school on feedback;
create trigger feedback_school before insert on feedback for each row execute function feedback_fill_school();

alter table feedback enable row level security;

-- Only reviewers (and the owner) can send feedback, and only as themselves
drop policy if exists "reviewers send feedback" on feedback;
create policy "reviewers send feedback" on feedback for insert
  with check (
    user_id = auth.uid() and exists (
      select 1 from enrollments e
      where e.course_id = feedback.course_id
        and lower(e.email) = lower(auth.jwt() ->> 'email')
        and e.avatar_code in ('reviewer','owner')));

drop policy if exists "own feedback" on feedback;
create policy "own feedback" on feedback for select using (user_id = auth.uid());

drop policy if exists "owner reads feedback" on feedback;
create policy "owner reads feedback" on feedback for select
  using (exists (select 1 from schools s where s.id = school_id and s.owner_id = auth.uid()));

grant select, insert on feedback to authenticated;
grant all on feedback to service_role;
