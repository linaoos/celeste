create table public.memories (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade default auth.uid(),
 content text not null check(length(content) between 1 and 300),
 created_at timestamptz not null default now()
);
create index memory_feed on public.memories(user_id,created_at desc);
alter table public.memories enable row level security;
revoke all on public.memories from anon, public, authenticated;
grant select, insert, update, delete on public.memories to authenticated;
create policy own_rows on public.memories for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
