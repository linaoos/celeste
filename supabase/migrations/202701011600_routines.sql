-- Routines MVP. Additive and idempotent. Does not change celeste-web or existing chat tables
-- beyond an unread counter the current main client ignores.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists pgmq;

alter table public.web_chats
  add column if not exists unread_count integer not null default 0;

create table if not exists public.routine_limits (
  id integer primary key default 1 check (id = 1),
  max_runs_per_day integer not null default 30 check (max_runs_per_day > 0),
  min_interval_minutes integer not null default 15 check (min_interval_minutes >= 15),
  max_active_routines integer not null default 10 check (max_active_routines > 0),
  max_steps integer not null default 12 check (max_steps > 0),
  run_timeout_seconds integer not null default 120 check (run_timeout_seconds between 30 and 280)
);

insert into public.routine_limits (id) values (1)
on conflict (id) do nothing;

create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  bot_id text not null check (length(bot_id) between 1 and 40),
  name text not null check (length(name) between 1 and 120),
  instruction text not null check (length(instruction) between 1 and 4000),
  schedule text not null check (length(schedule) between 1 and 200),
  timezone text not null default 'Europe/Moscow' check (length(timezone) between 1 and 64),
  enabled boolean not null default true,
  next_run_at timestamptz,
  last_run_at timestamptz,
  requires_approval_for_actions boolean not null default true,
  chat_id uuid references public.web_chats on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.routine_runs (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null check (status in ('queued', 'running', 'waiting_approval', 'succeeded', 'failed', 'skipped_limit')),
  trigger text not null default 'schedule' check (trigger in ('schedule', 'manual', 'resume')),
  started_at timestamptz,
  finished_at timestamptz,
  output_message_id uuid references public.web_messages on delete set null,
  error text,
  checkpoints jsonb not null default '[]'::jsonb,
  token_usage jsonb not null default '{}'::jsonb,
  tool_usage jsonb not null default '{}'::jsonb,
  queue_msg_id bigint,
  lease_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_secrets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (name ~ '^[A-Za-z][A-Za-z0-9_]{0,63}$'),
  vault_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists routines_due on public.routines (next_run_at) where enabled;
create index if not exists routines_user on public.routines (user_id, created_at desc);
create index if not exists routines_chat on public.routines (chat_id);
create index if not exists routine_runs_routine on public.routine_runs (routine_id, created_at desc);
create index if not exists routine_runs_user_day on public.routine_runs (user_id, created_at desc);
create index if not exists routine_runs_output on public.routine_runs (output_message_id);
create index if not exists user_secrets_user on public.user_secrets (user_id, created_at desc);

create unique index if not exists routine_runs_one_active
  on public.routine_runs (routine_id)
  where status in ('queued', 'running', 'waiting_approval');

alter table public.routine_limits enable row level security;
alter table public.routines enable row level security;
alter table public.routine_runs enable row level security;
alter table public.user_secrets enable row level security;

revoke all on public.routine_limits from anon, public, authenticated;
revoke all on public.routines from anon, public, authenticated;
revoke all on public.routine_runs from anon, public, authenticated;
revoke all on public.user_secrets from anon, public, authenticated;

grant select on public.routine_limits to authenticated;
grant select, insert, update, delete on public.routines to authenticated;
grant select on public.routine_runs to authenticated;
grant select (id, user_id, name, created_at) on public.user_secrets to authenticated;

drop policy if exists routine_limits_read on public.routine_limits;
create policy routine_limits_read on public.routine_limits
  for select to authenticated using (true);

drop policy if exists routines_own on public.routines;
create policy routines_own on public.routines
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists routine_runs_own on public.routine_runs;
create policy routine_runs_own on public.routine_runs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_secrets_own on public.user_secrets;
create policy user_secrets_own on public.user_secrets
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.cron_field_matches(field text, value integer)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  part text;
  bounds text[];
  step integer;
  low integer;
  high integer;
begin
  if field = '*' then
    return true;
  end if;
  foreach part in array string_to_array(field, ',') loop
    step := 1;
    if position('/' in part) > 0 then
      step := split_part(part, '/', 2)::integer;
      part := split_part(part, '/', 1);
    end if;
    if step is null or step < 1 then
      return false;
    end if;
    if part = '*' then
      if value % step = 0 then
        return true;
      end if;
    elsif position('-' in part) > 0 then
      bounds := string_to_array(part, '-');
      low := bounds[1]::integer;
      high := bounds[2]::integer;
      if value between low and high and ((value - low) % step) = 0 then
        return true;
      end if;
    elsif part::integer = value then
      return true;
    end if;
  end loop;
  return false;
exception when others then
  return false;
end;
$$;

create or replace function public.next_cron_at(expr text, tz text, after_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  fields text[];
  cursor_at timestamptz;
  local_ts timestamp;
  dow integer;
  i integer;
begin
  fields := regexp_split_to_array(btrim(expr), '\s+');
  if array_length(fields, 1) <> 5 then
    raise exception 'invalid cron';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    raise exception 'invalid timezone';
  end if;
  cursor_at := date_trunc('minute', after_at) + interval '1 minute';
  for i in 1..527040 loop
    local_ts := cursor_at at time zone tz;
    dow := extract(dow from local_ts)::integer;
    if public.cron_field_matches(fields[1], extract(minute from local_ts)::integer)
      and public.cron_field_matches(fields[2], extract(hour from local_ts)::integer)
      and public.cron_field_matches(fields[3], extract(day from local_ts)::integer)
      and public.cron_field_matches(fields[4], extract(month from local_ts)::integer)
      and (
        public.cron_field_matches(fields[5], dow)
        or (dow = 0 and public.cron_field_matches(fields[5], 7))
      )
    then
      return cursor_at;
    end if;
    cursor_at := cursor_at + interval '1 minute';
  end loop;
  raise exception 'cron has no upcoming run';
end;
$$;

create or replace function public.next_rrule_at(expr text, tz text, after_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[];
  item text;
  freq text := '';
  interval_n integer := 1;
  byhour integer := 8;
  byminute integer := 0;
  byday text := '';
  cursor_at timestamptz;
  local_ts timestamp;
  dow text;
  i integer;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    raise exception 'invalid timezone';
  end if;
  parts := string_to_array(upper(btrim(expr)), ';');
  foreach item in array parts loop
    if item like 'FREQ=%' then freq := split_part(item, '=', 2);
    elsif item like 'INTERVAL=%' then interval_n := split_part(item, '=', 2)::integer;
    elsif item like 'BYHOUR=%' then byhour := split_part(item, '=', 2)::integer;
    elsif item like 'BYMINUTE=%' then byminute := split_part(item, '=', 2)::integer;
    elsif item like 'BYDAY=%' then byday := split_part(item, '=', 2);
    end if;
  end loop;
  if freq not in ('HOURLY', 'DAILY', 'WEEKLY') or interval_n < 1 then
    raise exception 'invalid rrule';
  end if;
  cursor_at := date_trunc('minute', after_at) + interval '1 minute';
  for i in 1..527040 loop
    local_ts := cursor_at at time zone tz;
    dow := upper(to_char(local_ts, 'DY'));
    if extract(minute from local_ts)::integer = byminute
      and (
        (freq = 'HOURLY' and (extract(hour from local_ts)::integer % interval_n) = 0)
        or (freq = 'DAILY' and extract(hour from local_ts)::integer = byhour and ((extract(doy from local_ts)::integer - 1) % interval_n) = 0)
        or (
          freq = 'WEEKLY'
          and extract(hour from local_ts)::integer = byhour
          and (byday = '' or position(dow in byday) > 0)
        )
      )
    then
      return cursor_at;
    end if;
    cursor_at := cursor_at + interval '1 minute';
  end loop;
  raise exception 'rrule has no upcoming run';
end;
$$;

create or replace function public.next_routine_at(schedule text, tz text, after_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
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
  if new.next_run_at is null or (tg_op = 'UPDATE' and (new.schedule is distinct from old.schedule or new.timezone is distinct from old.timezone or (new.enabled and not old.enabled))) then
    new.next_run_at := public.next_routine_at(new.schedule, new.timezone, now());
  end if;
  return new;
end;
$$;

drop trigger if exists routines_guard on public.routines;
create trigger routines_guard
before insert or update on public.routines
for each row execute function public.routines_guard();

create or replace function public.save_user_secret(secret_name text, secret_value text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  vault_name text;
  new_id uuid;
  row_id uuid;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  if secret_name !~ '^[A-Za-z][A-Za-z0-9_]{0,63}$' or length(secret_value) < 1 or length(secret_value) > 4000 then
    raise exception 'invalid secret';
  end if;
  vault_name := 'ybot:' || uid::text || ':' || secret_name;
  select vault_id into existing from public.user_secrets where user_id = uid and name = secret_name;
  if existing is null then
    new_id := vault.create_secret(secret_value, vault_name, 'ybot user secret');
    insert into public.user_secrets (user_id, name, vault_id)
    values (uid, secret_name, new_id)
    returning id into row_id;
  else
    perform vault.update_secret(existing, secret_value, vault_name, 'ybot user secret');
    select id into row_id from public.user_secrets where user_id = uid and name = secret_name;
  end if;
  return row_id;
end;
$$;

create or replace function public.delete_user_secret(secret_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existing uuid;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  select vault_id into existing from public.user_secrets where user_id = uid and name = secret_name;
  if existing is null then
    return;
  end if;
  delete from vault.secrets where id = existing;
  delete from public.user_secrets where user_id = uid and name = secret_name;
end;
$$;

create or replace function public.routine_secret_ok(token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected text;
begin
  select decrypted_secret into expected
  from vault.decrypted_secrets
  where name = 'ybot_routine_executor_secret';
  return expected is not null and token is not null and expected = token;
end;
$$;

create or replace function public.routine_read_user_secret(owner uuid, secret_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  vault_name text;
  value text;
begin
  vault_name := 'ybot:' || owner::text || ':' || secret_name;
  select decrypted_secret into value from vault.decrypted_secrets where name = vault_name;
  return value;
end;
$$;

create or replace function public.routine_queue_read(vt integer, qty integer)
returns table (msg_id bigint, message jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select q.msg_id, q.message
  from pgmq.read('routine_runs', greatest(vt, 30), greatest(qty, 1)) q;
end;
$$;

create or replace function public.routine_queue_delete(message_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  return pgmq.delete('routine_runs', message_id);
end;
$$;

create or replace function public.claim_routine_run(target uuid, lease_seconds integer)
returns public.routine_runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed public.routine_runs;
begin
  update public.routine_runs
    set status = 'running',
        started_at = coalesce(started_at, now()),
        lease_until = now() + make_interval(secs => greatest(lease_seconds, 30))
    where id = target
      and (
        status = 'queued'
        or (status = 'running' and lease_until is not null and lease_until < now())
      )
    returning * into claimed;
  return claimed;
end;
$$;

create or replace function public.routine_queue_send(payload jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  sent bigint;
begin
  select pgmq.send('routine_runs', payload) into sent;
  return sent;
end;
$$;

create or replace function public.enqueue_routine_run(target uuid, run_trigger text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  routine public.routines%rowtype;
  limits public.routine_limits%rowtype;
  used integer;
  run_id uuid;
  msg_id bigint;
  note text;
  chat uuid;
begin
  select * into routine from public.routines where id = target for update;
  if not found then
    raise exception 'routine missing';
  end if;
  if exists (
    select 1 from public.routine_runs
    where routine_id = routine.id and status in ('queued', 'running', 'waiting_approval')
  ) then
    return null;
  end if;
  select * into limits from public.routine_limits where id = 1;
  select count(*) into used
  from public.routine_runs
  where user_id = routine.user_id
    and created_at >= date_trunc('day', now())
    and status <> 'skipped_limit';
  if routine.chat_id is null then
    insert into public.web_chats (user_id, bot_id, title, pinned)
    values (routine.user_id, routine.bot_id, routine.name, true)
    returning id into chat;
    update public.routines set chat_id = chat where id = routine.id;
    routine.chat_id := chat;
  end if;
  if used >= limits.max_runs_per_day then
    insert into public.routine_runs (routine_id, user_id, status, trigger, started_at, finished_at, error)
    values (routine.id, routine.user_id, 'skipped_limit', run_trigger, now(), now(), 'daily limit')
    returning id into run_id;
    note := 'Лимит запусков на сегодня исчерпан: ' || limits.max_runs_per_day::text || ' из ' || limits.max_runs_per_day::text || '.';
    insert into public.web_messages (user_id, chat_id, role, kind, content, payload)
    values (routine.user_id, routine.chat_id, 'system', 'text', note, jsonb_build_object('routine_run_id', run_id));
    update public.web_chats
      set unread_count = unread_count + 1, updated_at = now()
      where id = routine.chat_id;
    update public.routines set last_run_at = now() where id = routine.id;
    return run_id;
  end if;
  insert into public.routine_runs (routine_id, user_id, status, trigger)
  values (routine.id, routine.user_id, 'queued', run_trigger)
  returning id into run_id;
  msg_id := public.routine_queue_send(jsonb_build_object('run_id', run_id, 'routine_id', routine.id));
  update public.routine_runs set queue_msg_id = msg_id where id = run_id;
  return run_id;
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
    update public.routines
      set next_run_at = public.next_routine_at(routine.schedule, routine.timezone, now()),
          last_run_at = now()
      where id = routine.id;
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

create or replace function public.request_routine_run(target uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  run_id uuid;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  select user_id into owner from public.routines where id = target;
  if owner is distinct from uid then
    raise exception 'auth';
  end if;
  run_id := public.enqueue_routine_run(target, 'manual');
  perform public.routine_tick();
  return run_id;
end;
$$;

create or replace function public.resolve_routine_approval(run uuid, approved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current public.routine_runs%rowtype;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  select * into current from public.routine_runs where id = run for update;
  if not found or current.user_id <> uid or current.status <> 'waiting_approval' then
    raise exception 'approval unavailable';
  end if;
  if not approved then
    update public.routine_runs
      set status = 'failed', finished_at = now(), error = 'rejected'
      where id = run;
    return;
  end if;
  update public.routine_runs
    set status = 'queued',
        trigger = 'resume',
        checkpoints = checkpoints || jsonb_build_array(jsonb_build_object('kind', 'approval', 'approved', true, 'at', now()))
    where id = run;
  perform public.routine_queue_send(jsonb_build_object('run_id', run, 'routine_id', current.routine_id));
  perform public.routine_tick();
end;
$$;

do $$
begin
  if not exists (select 1 from pgmq.list_queues() where queue_name = 'routine_runs') then
    perform pgmq.create('routine_runs');
  end if;
end $$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'ybot-routines-tick') then
    perform cron.unschedule('ybot-routines-tick');
  end if;
  perform cron.schedule('ybot-routines-tick', '* * * * *', 'select public.routine_tick()');
end $$;

revoke all on function public.cron_field_matches(text, integer) from public, anon, authenticated;
revoke all on function public.next_cron_at(text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.next_rrule_at(text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.next_routine_at(text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.routine_interval_ok(text, text) from public, anon, authenticated;
revoke all on function public.routines_guard() from public, anon, authenticated;
revoke all on function public.routine_secret_ok(text) from public, anon, authenticated;
revoke all on function public.routine_read_user_secret(uuid, text) from public, anon, authenticated;
revoke all on function public.routine_queue_read(integer, integer) from public, anon, authenticated;
revoke all on function public.routine_queue_delete(bigint) from public, anon, authenticated;
revoke all on function public.routine_queue_send(jsonb) from public, anon, authenticated;
revoke all on function public.claim_routine_run(uuid, integer) from public, anon, authenticated;
revoke all on function public.enqueue_routine_run(uuid, text) from public, anon, authenticated;
revoke all on function public.routine_tick() from public, anon, authenticated;

grant execute on function public.save_user_secret(text, text) to authenticated;
grant execute on function public.delete_user_secret(text) to authenticated;
grant execute on function public.request_routine_run(uuid) to authenticated;
grant execute on function public.resolve_routine_approval(uuid, boolean) to authenticated;
grant execute on function public.next_routine_at(text, text, timestamptz) to authenticated;
grant execute on function public.routine_interval_ok(text, text) to authenticated;

grant execute on function public.routine_secret_ok(text) to service_role;
grant execute on function public.routine_read_user_secret(uuid, text) to service_role;
grant execute on function public.routine_queue_read(integer, integer) to service_role;
grant execute on function public.routine_queue_delete(bigint) to service_role;
grant execute on function public.routine_queue_send(jsonb) to service_role;
grant execute on function public.claim_routine_run(uuid, integer) to service_role;
grant execute on function public.routine_tick() to service_role;

revoke all on function public.save_user_secret(text, text) from public, anon;
revoke all on function public.delete_user_secret(text) from public, anon;
revoke all on function public.request_routine_run(uuid) from public, anon;
revoke all on function public.resolve_routine_approval(uuid, boolean) from public, anon;
