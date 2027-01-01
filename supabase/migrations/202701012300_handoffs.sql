create table if not exists public.bot_handoffs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  from_bot text not null check (length(from_bot) between 1 and 40),
  to_bot text not null check (length(to_bot) between 1 and 40),
  origin_chat uuid references public.web_chats on delete set null,
  task text not null check (length(task) between 1 and 4000),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'rejected')),
  depth integer not null default 0 check (depth between 0 and 3),
  created_at timestamptz not null default now()
);

create index if not exists bot_handoffs_user_time on public.bot_handoffs (user_id, created_at desc);

alter table public.bot_handoffs enable row level security;
revoke all on public.bot_handoffs from anon, public, authenticated;
grant select on public.bot_handoffs to authenticated;

drop policy if exists bot_handoffs_own on public.bot_handoffs;
create policy bot_handoffs_own on public.bot_handoffs
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update on public.bot_handoffs to service_role;
