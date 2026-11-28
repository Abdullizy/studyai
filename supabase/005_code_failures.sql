-- Run ONCE in Supabase SQL Editor (after 004). Remembers wrong-code tries so guessing can be slowed down.
create table if not exists public.code_failures (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists code_failures_ip_idx on public.code_failures (ip_hash, created_at desc);
alter table public.code_failures enable row level security; -- no policies: only server code with the private key can use it
grant all on public.code_failures to service_role;
