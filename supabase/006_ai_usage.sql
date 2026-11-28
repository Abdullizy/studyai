-- Run ONCE in Supabase SQL Editor. Logs how many AI tokens each request used, for the meter at the top of the teacher pages.
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  provider text not null,
  model text,
  prompt_tokens int not null default 0,
  completion_tokens int not null default 0,
  total_tokens int not null default 0,
  remaining_tokens int,
  remaining_requests int,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at desc);
alter table public.ai_usage enable row level security; -- no policies: only server code with the private key can use it
grant all on public.ai_usage to service_role;
grant usage, select on sequence public.ai_usage_id_seq to service_role;
