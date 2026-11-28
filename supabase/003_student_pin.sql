-- Run ONCE in Supabase SQL Editor (after 001/002). Adds the student's 4-digit PIN.
alter table public.students
  add column if not exists pin_hash text,
  add column if not exists pin_failures int not null default 0,
  add column if not exists locked_at timestamptz;
