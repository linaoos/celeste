create table if not exists public.study_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  topic text not null check (length(topic) between 1 and 200),
  level text not null check (length(level) between 1 and 40),
  deadline date not null,
  minutes integer not null check (minutes between 10 and 240),
  plan jsonb not null default '{}'::jsonb,
  progress integer not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.study_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  goal_id uuid not null references public.study_goals on delete cascade,
  prompt text not null,
  answer text not null,
  due timestamptz not null default now(),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists study_goals_user on public.study_goals (user_id, created_at desc);
create index if not exists study_cards_due on public.study_cards (user_id, due);

alter table public.study_goals enable row level security;
alter table public.study_cards enable row level security;
revoke all on public.study_goals from anon, public, authenticated;
revoke all on public.study_cards from anon, public, authenticated;
grant select, insert, update, delete on public.study_goals to authenticated;
grant select, insert, update, delete on public.study_cards to authenticated;

drop policy if exists study_goals_own on public.study_goals;
create policy study_goals_own on public.study_goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists study_cards_own on public.study_cards;
create policy study_cards_own on public.study_cards
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
