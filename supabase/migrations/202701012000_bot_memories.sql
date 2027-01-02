-- Per-bot memory for the web client. Additive. The Android memories table stays unchanged.

create table if not exists public.bot_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  bot_id text not null check (length(bot_id) between 1 and 40),
  content text not null check (length(content) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bot_memories_feed
  on public.bot_memories (user_id, bot_id, updated_at desc);

alter table public.bot_memories enable row level security;

revoke all on public.bot_memories from anon, public, authenticated;
grant select, insert, update, delete on public.bot_memories to authenticated;

drop policy if exists bot_memories_own on public.bot_memories;
create policy bot_memories_own on public.bot_memories
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
