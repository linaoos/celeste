create table public.profiles (
 user_id uuid primary key references auth.users on delete cascade default auth.uid(),
 display_name text, created_at timestamptz not null default now()
);
create table public.settings (
 user_id uuid primary key references auth.users on delete cascade default auth.uid(),
 confirmations text not null default 'always' check (confirmations in ('always','sensitive')),
 word_limit int not null default 25 check(word_limit between 5 and 50),
 volume real not null default 0.8 check(volume between 0 and 1),
 language text not null default 'ru' check(language in ('ru','en')),
 sensitivity real not null default 0.5 check(sensitivity between 0 and 1),
 overlay boolean not null default true
);
create table public.blocked_apps (
 user_id uuid references auth.users on delete cascade default auth.uid(),
 package text not null check(length(package) between 1 and 255),
 primary key(user_id,package)
);
create table public.task_history (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade default auth.uid(),
 command text not null, steps jsonb not null default '[]' check(jsonb_typeof(steps)='array'),
 result text not null, status text not null, created_at timestamptz not null default now()
);
create table public.cards (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade default auth.uid(),
 title text not null, markdown text not null, created_at timestamptz not null default now()
);
create index history_feed on public.task_history(user_id,created_at desc);
create index card_feed on public.cards(user_id,created_at desc);
do $$
declare t text;
begin
 foreach t in array array['profiles','settings','blocked_apps','task_history','cards'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, public, authenticated',t);
  execute format('grant select, insert, update, delete on public.%I to authenticated',t);
  execute format('create policy own_rows on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t);
 end loop;
end $$;
create schema if not exists celeste_private;
revoke all on schema celeste_private from public,anon,authenticated;
create function celeste_private.register() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 insert into public.profiles(user_id) values(new.id);
 insert into public.settings(user_id) values(new.id);
 return new;
end $$;
revoke all on function celeste_private.register() from public,anon,authenticated;
create trigger celeste_signup after insert on auth.users for each row execute function celeste_private.register();
