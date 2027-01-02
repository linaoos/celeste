-- Completed one-off routines stay disabled and are not rescheduled a century ahead.

create or replace function public.routine_interval_ok(schedule text, tz text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  first_at timestamptz;
  second_at timestamptz;
  min_minutes integer;
begin
  if upper(btrim(schedule)) like 'ONCE:%' then
    perform public.next_once_at(schedule, tz, now() - interval '100 years');
    return true;
  end if;
  select min_interval_minutes into min_minutes from public.routine_limits where id = 1;
  first_at := public.next_routine_at(schedule, tz, now());
  second_at := public.next_routine_at(schedule, tz, first_at);
  return second_at >= first_at + make_interval(mins => coalesce(min_minutes, 15));
exception when others then
  return false;
end;
$$;

create or replace function public.routines_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  active_count integer;
  max_active integer;
begin
  if not public.routine_interval_ok(new.schedule, new.timezone) then
    raise exception 'schedule interval must be at least 15 minutes';
  end if;
  if new.enabled then
    select max_active_routines into max_active from public.routine_limits where id = 1;
    select count(*) into active_count
    from public.routines
    where user_id = new.user_id and enabled and id <> new.id;
    if active_count >= coalesce(max_active, 10) then
      raise exception 'active routine limit reached';
    end if;
  end if;
  if upper(btrim(new.schedule)) like 'ONCE:%' and not new.enabled and new.next_run_at is null then
    return new;
  end if;
  if new.next_run_at is null or (tg_op = 'UPDATE' and (new.schedule is distinct from old.schedule or new.timezone is distinct from old.timezone or (new.enabled and not old.enabled))) then
    new.next_run_at := public.next_routine_at(new.schedule, new.timezone, now());
  end if;
  return new;
end;
$$;

update public.routines
set next_run_at = null
where id = '6332ef2b-d7e2-4781-9ef8-d76339866a53'
  and enabled = false;
