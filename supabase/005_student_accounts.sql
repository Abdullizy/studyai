-- Run ONCE in Supabase SQL Editor (after 004). Student accounts: real name + password, login with a 12-character serial.
create table if not exists public.student_accounts (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  serial text not null unique,
  password_hash text not null,
  serial_confirmed_at timestamptz,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

-- Students never touch the database directly. Only server code (private key) reads and writes this table.
alter table public.student_accounts enable row level security;
grant all on public.student_accounts to service_role;
