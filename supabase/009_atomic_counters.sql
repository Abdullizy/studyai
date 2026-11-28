-- Run ONCE in Supabase SQL Editor (after 008_exam_closes_at.sql), in your teacher project.
--
-- Fixes a real (if low-probability) bug: entry.ts's registerLoad and x/actions.ts's reportSuspicious
-- and enterCode each did "read the current count, add one, write it back" as two separate steps from
-- Node. Under genuine concurrency (two requests for the same entry landing at the same instant) that
-- can lose an increment - two readers can both read "1" and both write back "2", and one increment
-- vanishes. Each function below instead does ONLY the increment as a single SQL UPDATE, which Postgres
-- guarantees is atomic even with many requests hitting the same row: concurrent writers briefly queue
-- on that one row (milliseconds) and each sees the previous writer's result, so nothing is lost.
--
-- Deliberately NOT done here: closing the entry, or marking/scoring it. Those stay exactly where they
-- already were, in TypeScript (finishEntry in entry.ts, which also calls markEntry to score the
-- attempt) - these functions only hand back a correct, race-free count for that existing code to act
-- on. Folding the close+score logic into SQL too would mean duplicating finishEntry's job in two
-- places, and finishEntry's own WHERE status = 'started' guard would then never match (the row would
-- already say 'closed'), silently skipping scoring entirely - worse than the bug being fixed.

create or replace function public.register_entry_load(p_entry_id uuid, p_max_refreshes int)
returns table(is_first boolean, refreshes int, current_index int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loads int;
  v_index int;
  v_refreshes int;
begin
  update public.entries set exam_loads = exam_loads + 1
  where id = p_entry_id
  returning exam_loads, entries.current_index into v_loads, v_index;

  if v_loads is null then
    return query select false, 0, 0; -- no such entry
    return;
  end if;
  if v_loads <= 1 then
    return query select true, 0, v_index; -- first time opening it: not a refresh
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

create or replace function public.report_entry_leave(p_entry_id uuid, p_kind text)
returns table(leave_count int)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- No trimming needed on leave_log here (the original code capped it at 20): MAX_LEAVES is 2, so the
  -- exam closes (and the caller stops calling this) well before the log could ever grow past 2 entries.
  return query
    update public.entries
    set leave_count = leave_count + 1,
        leave_log = coalesce(leave_log, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', now(), 'kind', left(p_kind, 20)))
    where id = p_entry_id and status = 'started'
    returning leave_count;
end;
$$;

create or replace function public.register_code_try(p_entry_id uuid)
returns table(tries int)
language sql
security definer
set search_path = public
as $$
  update public.entries set code_tries = code_tries + 1
  where id = p_entry_id and status = 'pending'
  returning code_tries;
$$;

revoke all on function public.register_entry_load, public.report_entry_leave, public.register_code_try from public, anon, authenticated;
grant execute on function public.register_entry_load, public.report_entry_leave, public.register_code_try to service_role;
