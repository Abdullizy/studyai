-- Run ONCE in Supabase SQL Editor, after schema.sql.
-- Teachers have accounts. Students are just a name + personal code per exam.

-- Everyone who signs up is a teacher.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, school)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'teacher',
    nullif(new.raw_user_meta_data ->> 'school', '')
  );
  return new;
end;
$$;
update public.profiles set role = 'teacher';

-- Out with account-based attempts.
drop policy if exists "teachers read profiles of their students" on public.profiles;
drop table if exists public.answers;
drop table if exists public.attempts;

-- Students: one row per student per exam, each with a personal code.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  name text not null,
  code text not null unique,
  created_at timestamptz not null default now()
);
create index students_exam_idx on public.students (exam_id);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students (id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score numeric
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  answer_text text,
  awarded_marks numeric,
  ai_feedback text,
  needs_review boolean not null default false,
  unique (attempt_id, question_id)
);

alter table public.students enable row level security;
alter table public.attempts enable row level security;
alter table public.answers  enable row level security;

create policy "teachers manage own students" on public.students
  for all
  using (exists (select 1 from public.exams e where e.id = students.exam_id and e.teacher_id = auth.uid()))
  with check (exists (select 1 from public.exams e where e.id = students.exam_id and e.teacher_id = auth.uid()));

create policy "teachers read attempts on own exams" on public.attempts
  for select using (
    exists (
      select 1 from public.students s
      join public.exams e on e.id = s.exam_id
      where s.id = attempts.student_id and e.teacher_id = auth.uid()
    )
  );

create policy "teachers read answers on own exams" on public.answers
  for select using (
    exists (
      select 1 from public.attempts a
      join public.students s on s.id = a.student_id
      join public.exams e on e.id = s.exam_id
      where a.id = answers.attempt_id and e.teacher_id = auth.uid()
    )
  );

create policy "teachers update answers on own exams" on public.answers
  for update using (
    exists (
      select 1 from public.attempts a
      join public.students s on s.id = a.student_id
      join public.exams e on e.id = s.exam_id
      where a.id = answers.attempt_id and e.teacher_id = auth.uid()
    )
  );

grant select, insert, update, delete on public.students to authenticated;
grant select on public.attempts to authenticated;
grant select, update on public.answers to authenticated;
grant all on all tables in schema public to service_role;

-- Students have no direct database access. Exam pages use server code with the private key.
