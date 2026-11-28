-- Run ONCE in Supabase SQL Editor (after 007_exam_entries.sql).
-- The teacher can set a closing time: nobody can start after it, and anyone still writing is submitted at that time.
alter table public.exams add column if not exists closes_at timestamptz;
