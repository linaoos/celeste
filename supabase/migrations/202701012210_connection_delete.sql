-- Users can remove their own connection and its vault secret.
-- The table stays select-only for authenticated so tokens never leave the server.

create or replace function public.delete_connection(p_provider text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  vault uuid;
begin
  if uid is null then
    raise exception 'auth';
  end if;
  if p_provider is null or length(p_provider) < 1 or length(p_provider) > 40 then
    raise exception 'invalid connection';
  end if;
  select vault_id into vault
  from public.connections
  where user_id = uid and provider = p_provider;
  delete from public.connections
  where user_id = uid and provider = p_provider;
  if vault is not null then
    delete from vault.secrets where id = vault;
  end if;
end;
$$;

revoke all on function public.delete_connection(text) from public, anon;
grant execute on function public.delete_connection(text) to authenticated;
