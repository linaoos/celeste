-- One-off reminders and correct next-run handling. Additive.

create or replace function public.next_once_at(expr text, tz text, after_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  local_text text;
  local_ts timestamp;
  run_at timestamptz;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    raise exception 'invalid timezone';
  end if;
  local_text := btrim(substr(expr, 6));
  local_ts := local_text::timestamp;
  run_at := local_ts at time zone tz;
  if run_at > after_at then
    return run_at;
  end if;
  return after_at + interval '100 years';
exception when others then
  raise exception 'invalid one-off schedule';
end;
$$;

create or replace function public.next_routine_at(schedule text, tz text, after_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if upper(btrim(schedule)) like 'ONCE:%' then
    return public.next_once_at(schedule, tz, after_at);
  end if;
  if upper(btrim(schedule)) like 'FREQ=%' then
    return public.next_rrule_at(schedule, tz, after_at);
  end if;
  return public.next_cron_at(schedule, tz, after_at);
end;
$$;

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
    return public.next_once_at(schedule, tz, now()) > now();
  end if;
  select min_interval_minutes into min_minutes from public.routine_limits where id = 1;
  first_at := public.next_routine_at(schedule, tz, now());
  second_at := public.next_routine_at(schedule, tz, first_at);
  return second_at >= first_at + make_interval(mins => coalesce(min_minutes, 15));
exception when others then
  return false;
end;
$$;

create or replace function public.routine_tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  routine record;
  queued integer := 0;
  executor_url text;
  executor_secret text;
  pending integer;
begin
  for routine in
    select id, schedule, timezone
    from public.routines
    where enabled and next_run_at is not null and next_run_at <= now()
    order by next_run_at
    for update skip locked
  loop
    perform public.enqueue_routine_run(routine.id, 'schedule');
    if upper(btrim(routine.schedule)) like 'ONCE:%' then
      update public.routines
        set enabled = false,
            next_run_at = null,
            last_run_at = now()
        where id = routine.id;
    else
      update public.routines
        set next_run_at = public.next_routine_at(routine.schedule, routine.timezone, now()),
            last_run_at = now()
        where id = routine.id;
    end if;
    queued := queued + 1;
  end loop;

  update public.routine_runs
    set status = 'queued', lease_until = null
    where status = 'running' and lease_until is not null and lease_until < now();

  select count(*) into pending
  from public.routine_runs
  where status = 'queued';

  if pending > 0 then
    select decrypted_secret into executor_url from vault.decrypted_secrets where name = 'ybot_routine_executor_url';
    select decrypted_secret into executor_secret from vault.decrypted_secrets where name = 'ybot_routine_executor_secret';
    if executor_url is not null and executor_secret is not null then
      perform net.http_post(
        url := executor_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-routine-secret', executor_secret
        ),
        body := jsonb_build_object('source', 'cron', 'pending', pending),
        timeout_milliseconds := 140000
      );
    end if;
  end if;
  return queued;
end;
$$;

revoke all on function public.next_once_at(text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.next_routine_at(text, text, timestamptz) to authenticated;
grant execute on function public.routine_interval_ok(text, text) to authenticated;
