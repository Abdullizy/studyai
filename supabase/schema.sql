-- StudyAI database. Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

-- ---------- Profiles (one per user, holds the role) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('teacher', 'student')),
  school text,
  created_at timestamptz not null default now()
);

-- Create the profile automatically when someone signs up.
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
    case when new.raw_user_meta_data ->> 'role' = 'teacher' then 'teacher' else 'student' end,
    nullif(new.raw_user_meta_data ->> 'school', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Used by the policies below. Security definer avoids policy recursion.
create or replace function public.is_teacher()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;

-- ---------- Exams ----------
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  subject text,
  source_text text,
  time_limit_minutes int not null default 45 check (time_limit_minutes > 0),
  share_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  results_released boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Questions ----------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  position int not null,
  type text not null check (type in ('mcq', 'truefalse', 'short', 'fill', 'theory')),
  text text not null,
  options jsonb,
  correct_answer text,
  marking_guide text,
  marks int not null default 1 check (marks >= 0),
  created_at timestamptz not null default now()
);
create index questions_exam_idx on public.questions (exam_id, position);

-- ---------- Attempts (one per student per exam) ----------
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score numeric,
  unique (exam_id, student_id)
);

-- ---------- Answers ----------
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

-- ---------- Row Level Security ----------
alter table public.profiles  enable row level security;
alter table public.exams     enable row level security;
alter table public.questions enable row level security;
alter table public.attempts  enable row level security;
alter table public.answers   enable row level security;

create policy "read own profile" on public.profiles
  for select using (id = auth.uid());

create policy "teachers read profiles of their students" on public.profiles
  for select using (
    exists (
      select 1 from public.attempts a
      join public.exams e on e.id = a.exam_id
      where a.student_id = profiles.id and e.teacher_id = auth.uid()
    )
  );

create policy "teachers manage own exams" on public.exams
  for all
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid() and public.is_teacher());

create policy "teachers manage own questions" on public.questions
  for all
  using (exists (select 1 from public.exams e where e.id = questions.exam_id and e.teacher_id = auth.uid()))
  with check (exists (select 1 from public.exams e where e.id = questions.exam_id and e.teacher_id = auth.uid()));

create policy "teachers read attempts on own exams" on public.attempts
  for select using (exists (select 1 from public.exams e where e.id = attempts.exam_id and e.teacher_id = auth.uid()));

create policy "teachers read answers on own exams" on public.answers
  for select using (
    exists (
      select 1 from public.attempts a
      join public.exams e on e.id = a.exam_id
      where a.id = answers.attempt_id and e.teacher_id = auth.uid()
    )
  );

create policy "teachers update answers on own exams" on public.answers
  for update using (
    exists (
      select 1 from public.attempts a
      join public.exams e on e.id = a.exam_id
      where a.id = answers.attempt_id and e.teacher_id = auth.uid()
    )
  );

-- Students get no direct table access on purpose. The exam pages will read and write
-- through server code, so students can never see correct answers or unreleased scores.

-- ---------- Permissions for the Data API ----------
-- Needed because "Automatically expose new tables" is turned off (safer).
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.exams, public.questions to authenticated;
grant select on public.attempts to authenticated;
grant select, update on public.answers to authenticated;
grant execute on function public.is_teacher() to authenticated;
-- Server-only code (used later for student exams and marking) runs as service_role.
grant all on all tables in schema public to service_role;
