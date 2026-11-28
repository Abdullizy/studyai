-- Run ONCE in Supabase SQL Editor (after 003). Device lock + tab-leave tracking.
alter table public.students
  add column if not exists device_id text,
  add column if not exists lock_reason text;

alter table public.attempts
  add column if not exists leave_count int not null default 0,
  add column if not exists leave_log jsonb not null default '[]'::jsonb;
