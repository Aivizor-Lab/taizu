-- TAIZU memory: short facts the user lets TAIZU remember. Only the user can see, add or delete their own.
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 300),
  created_at timestamptz not null default now()
);

create index if not exists memories_user_idx on public.memories (user_id, created_at desc);

alter table public.memories enable row level security;

drop policy if exists "own memories" on public.memories;
create policy "own memories" on public.memories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
