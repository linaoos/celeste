-- Generic connections. Telegram is the first adapter. Tokens stay in Vault.

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  provider text not null check (provider in ('telegram', 'email', 'slack', 'github')),
  bot_id text check (bot_id is null or length(bot_id) between 1 and 40),
  status text not null default 'disconnected' check (status in ('disconnected', 'pending', 'connected', 'error')),
  external_name text,
  external_chat_id text,
  deliver_routines boolean not null default true,
  vault_id uuid,
  webhook_secret text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

create index if not exists connections_user on public.connections (user_id, provider);
create unique index if not exists connections_webhook_secret
  on public.connections (webhook_secret)
  where webhook_secret is not null;

alter table public.connections enable row level security;
revoke all on public.connections from anon, public, authenticated;
grant select (id, user_id, provider, bot_id, status, external_name, external_chat_id, deliver_routines, last_error, created_at, updated_at)
  on public.connections to authenticated;

drop policy if exists connections_own on public.connections;
create policy connections_own on public.connections
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.save_connection_token(p_provider text, p_token text, p_bot_id text, p_deliver boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  vault_name text;
  new_vault uuid;
  row_id uuid;
  secret text;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  if p_provider <> 'telegram' or length(p_token) < 20 or length(p_token) > 200 then
    raise exception 'invalid connection';
  end if;
  vault_name := 'ybot-conn:' || uid::text || ':' || p_provider;
  select vault_id into existing from public.connections where user_id = uid and provider = p_provider;
  if existing is null then
    new_vault := vault.create_secret(p_token, vault_name, 'ybot connection token');
  else
    perform vault.update_secret(existing, p_token, vault_name, 'ybot connection token');
    new_vault := existing;
  end if;
  secret := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.connections (user_id, provider, bot_id, status, vault_id, webhook_secret, deliver_routines, updated_at)
  values (uid, p_provider, nullif(p_bot_id, ''), 'pending', new_vault, secret, coalesce(p_deliver, true), now())
  on conflict (user_id, provider) do update
    set bot_id = excluded.bot_id,
        status = 'pending',
        vault_id = excluded.vault_id,
        webhook_secret = coalesce(public.connections.webhook_secret, excluded.webhook_secret),
        deliver_routines = excluded.deliver_routines,
        last_error = null,
        updated_at = now()
  returning id into row_id;
  return row_id;
end;
$$;

create or replace function public.connection_webhook_secret(p_provider text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  secret text;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  select webhook_secret into secret from public.connections where user_id = uid and provider = p_provider;
  return secret;
end;
$$;

create or replace function public.read_connection_token(p_connection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  vault uuid;
  value text;
begin
  select vault_id into vault from public.connections where id = p_connection;
  if vault is null then
    return null;
  end if;
  select decrypted_secret into value from vault.decrypted_secrets where id = vault;
  return value;
end;
$$;

revoke all on function public.save_connection_token(text, text, text, boolean) from public, anon;
revoke all on function public.connection_webhook_secret(text) from public, anon;
revoke all on function public.read_connection_token(uuid) from public, anon, authenticated;
grant execute on function public.save_connection_token(text, text, text, boolean) to authenticated;
grant execute on function public.connection_webhook_secret(text) to authenticated;
grant execute on function public.read_connection_token(uuid) to service_role;
