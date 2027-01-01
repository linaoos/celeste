-- Web workspace for Celeste / Ybot. Additive only: do not edit applied migrations.
-- Crew columns already exist on the live project; IF NOT EXISTS keeps fresh forks compatible.

alter table public.settings
  add column if not exists premium boolean not null default false,
  add column if not exists phone_colleague text not null default 'a',
  add column if not exists onboarded boolean not null default false,
  add column if not exists colleagues jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'settings_phone_colleague_check'
  ) then
    alter table public.settings
      add constraint settings_phone_colleague_check
      check (phone_colleague in ('a', 'b'));
  end if;
end $$;

create table if not exists public.web_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  bot_id text not null check (bot_id in ('a', 'b')),
  title text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.web_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  chat_id uuid not null references public.web_chats on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  kind text not null default 'text',
  content text not null default '',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.web_automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null check (length(title) between 1 and 120),
  prompt text not null check (length(prompt) between 1 and 2000),
  schedule text not null default 'weekdays-morning',
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.web_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null check (length(title) between 1 and 120),
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists web_chats_feed on public.web_chats (user_id, updated_at desc);
create index if not exists web_messages_thread on public.web_messages (chat_id, created_at);
create index if not exists web_automations_feed on public.web_automations (user_id, created_at desc);
create index if not exists web_projects_feed on public.web_projects (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['web_chats', 'web_messages', 'web_automations', 'web_projects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, public, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
  end loop;
end $$;
