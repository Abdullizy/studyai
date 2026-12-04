-- Run ONCE in Supabase SQL Editor (after 009_atomic_counters.sql), in your teacher project.
--
-- Real bug reported: a student opens the unique link, types the code, and lands on the exam -
-- and the very first thing they see is "You refreshed the page... 1 of 3 refreshes used", even
-- though they never pressed refresh. They had just switched between the tab with their code and
-- the tab with the exam to paste it in. On a lot of phones (especially low-memory Android devices)
-- switching away from a brand-new tab for even a few seconds makes the browser throw the tab's
-- page away in the background to save memory; when the student switches back, the browser silently
-- reloads it from scratch. That reload hits the server exactly like a real refresh would - entry.ts's
-- own comments already said as much ("there's no signal a browser sends that reliably distinguishes
-- the two"), and v24p/v24q raised MAX_REFRESHES and fixed the warning text to match it, but neither
-- of those stopped this exact case from happening and being shown to the student.
--
-- This migration doesn't try to detect "was this a real refresh" (still genuinely not possible from
-- the server). Instead it narrows WHEN a reload can count against the budget at all: one that lands
-- within p_grace_ms of entries.started_at - while the student is still arriving, most likely still
-- mid tab-switch - is treated the same as the first load (no refresh counted, no reshuffle, nothing
-- shown). A reload once the student is minutes into actually answering questions is unaffected and
-- still counts exactly as before.

-- 009_atomic_counters.sql created register_entry_load(uuid, int) - two arguments. The version below
-- takes three, so to Postgres this isn't the same function being replaced, it's a second, overloaded
-- one with the same name sitting alongside the first (CREATE OR REPLACE only replaces a function whose
-- argument types match exactly). That's what the "function name ... is not unique" error is: once both
-- exist, a plain "register_entry_load" with no argument list (as the REVOKE/GRANT below originally did)
-- can't tell which of the two you mean. Drop the old two-argument one by its exact signature first so
-- only the new one is left.
drop function if exists public.register_entry_load(uuid, int);

create or replace function public.register_entry_load(p_entry_id uuid, p_max_refreshes int, p_grace_ms int default 20000)
returns table(is_first boolean, refreshes int, current_index int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loads int;
  v_index int;
  v_refreshes int;
  v_started timestamptz;
begin
  update public.entries set exam_loads = exam_loads + 1
  where id = p_entry_id
  returning exam_loads, entries.current_index, entries.started_at into v_loads, v_index, v_started;

  if v_loads is null then
    return query select false, 0, 0; -- no such entry
    return;
  end if;
  if v_loads <= 1 then
    return query select true, 0, v_index; -- first time opening it: not a refresh
    return;
  end if;
  if v_started is not null and (extract(epoch from (now() - v_started)) * 1000) < p_grace_ms then
    return query select true, 0, v_index; -- still arriving: don't spend the student's refresh budget on this
    return;
  end if;

  update public.entries set refresh_count = refresh_count + 1
  where id = p_entry_id and status = 'started'
  returning refresh_count into v_refreshes;

  -- v_refreshes is null if the entry isn't 'started' any more (e.g. time already ran out elsewhere);
  -- the caller's own settleEntry/status checks already handle that case, so 0 here is just a safe default.
  return query select false, coalesce(v_refreshes, 0), v_index;
end;
$$;

-- Argument types spelled out explicitly here (rather than just "register_entry_load") so this stays
-- unambiguous even if this file is ever run again, or against a database that already has both.
revoke all on function public.register_entry_load(uuid, int, int) from public, anon, authenticated;
grant execute on function public.register_entry_load(uuid, int, int) to service_role;
