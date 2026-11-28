-- Run ONCE in Supabase SQL Editor (after 005_student_accounts.sql and 006_ai_usage.sql).
-- One "entry" = one student taking one exam through the general link.

alter table public.exams add column if not exists questions_per_student int;

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  account_id uuid not null references public.student_accounts (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'started', 'submitted', 'closed', 'failed')),
  close_reason text,
  link_token text not null unique,
  code_hash text not null,
  code_tries int not null default 0,
  link_expires_at timestamptz not null,
  started_at timestamptz,
  submitted_at timestamptz,
  current_index int not null default 0,
  exam_loads int not null default 0,
  refresh_count int not null default 0,
  leave_count int not null default 0,
  leave_log jsonb not null default '[]'::jsonb,
  score numeric,
  max_score numeric,
  created_at timestamptz not null default now(),
  unique (exam_id, account_id)
);
create index if not exists entries_exam_idx on public.entries (exam_id);
create index if not exists entries_account_idx on public.entries (account_id);

-- The questions a student was given (fixed when they start), their order, their answers and marks.
create table if not exists public.entry_questions (
  entry_id uuid not null references public.entries (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  position int not null,
  option_order jsonb,
  answer_text text,
  awarded_marks numeric,
  needs_review boolean not null default false,
  ai_marks numeric,
  ai_feedback text,
  primary key (entry_id, question_id)
);

-- Students never touch these tables directly. Only server code (private key) reads and writes them.
alter table public.entries enable row level security;
alter table public.entry_questions enable row level security;
grant all on public.entries to service_role;
grant all on public.entry_questions to service_role;
