alter table public.settings
  add column if not exists premium boolean not null default false,
  add column if not exists phone_colleague text not null default 'a'
    check (phone_colleague in ('a','b')),
  add column if not exists onboarded boolean not null default false,
  add column if not exists colleagues jsonb not null default '[]'::jsonb;

create table if not exists public.image_quota (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  day date not null default ((timezone('utc', now()))::date),
  used int not null default 0 check (used >= 0)
);
alter table public.image_quota enable row level security;
revoke all on public.image_quota from anon, public, authenticated;
grant select on public.image_quota to authenticated;
grant select, insert, update, delete on public.image_quota to service_role;
create policy own_quota on public.image_quota for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.claim_image_slot()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  prem boolean := false;
  lim int;
  today date := (timezone('utc', now()))::date;
  rec public.image_quota%rowtype;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  select coalesce(premium, false) into prem from public.settings where user_id = uid;
  lim := case when prem then 6 else 2 end;
  insert into public.image_quota(user_id, day, used)
    values (uid, today, 0)
    on conflict (user_id) do nothing;
  select * into rec from public.image_quota where user_id = uid for update;
  if rec.day is distinct from today then
    update public.image_quota set day = today, used = 0 where user_id = uid;
    rec.used := 0;
  end if;
  if rec.used >= lim then
    return jsonb_build_object('ok', false, 'used', rec.used, 'limit', lim);
  end if;
  update public.image_quota set used = used + 1 where user_id = uid;
  return jsonb_build_object('ok', true, 'used', rec.used + 1, 'limit', lim);
end;
$$;
revoke all on function public.claim_image_slot() from public, anon;
grant execute on function public.claim_image_slot() to authenticated;
