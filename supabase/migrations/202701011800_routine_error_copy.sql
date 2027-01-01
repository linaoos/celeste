-- Store routine run errors in Russian. Existing English values stay readable through the UI mapping.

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
    values (routine.id, routine.user_id, 'skipped_limit', run_trigger, now(), now(), 'Лимит запусков на сегодня исчерпан.')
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
      set status = 'failed', finished_at = now(), error = 'Отклонено.'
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

revoke all on function public.enqueue_routine_run(uuid, text) from public, anon, authenticated;
revoke all on function public.resolve_routine_approval(uuid, boolean) from public, anon;
grant execute on function public.resolve_routine_approval(uuid, boolean) to authenticated;
