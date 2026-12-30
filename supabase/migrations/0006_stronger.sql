-- TAIZU 0006: a stronger database. Run once in Supabase: SQL Editor -> New query -> paste this file -> Run.
-- It is safe to run again. It deletes nothing, and TAIZU works before and after it.
--
-- Until now, one rule protected each table: you can only reach your own rows. That rule stays. This adds more walls behind it:
--   1. Visitors who aren't signed in can't touch any table, and signed-in people only the columns the app uses.
--   2. Nobody can store endless text or endless rows, so one account can't fill the database for everyone.
--   3. Today's counts (messages, pictures, voice notes) are kept here, so they are right after a restart of TAIZU's server.
--   4. New accounts can only be made with Google, even if another way is switched on by mistake.

begin;

-- ---------------------------------------------------------------- 1. Who may touch what
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant select, delete on public.folders, public.conversations, public.messages, public.memories to authenticated;
grant insert (id, name, position), update (name, position) on public.folders to authenticated;
grant insert (id, title, folder_id, section), update (title, folder_id, share_token) on public.conversations to authenticated;
grant insert (id, conversation_id, role, content, model, category, mode), update (content) on public.messages to authenticated;
grant insert (id, content), update (content) on public.memories to authenticated;
grant select, update (name, mode, tone, memory_enabled) on public.profiles to authenticated;

-- The same rule as before: your own rows only. Written so the database asks who you are once per request, not once per
-- row, and a chat can only be put in your own folder.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "own folders" on public.folders;
create policy "own folders" on public.folders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own conversations" on public.conversations;
create policy "own conversations" on public.conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (folder_id is null or exists (select 1 from public.folders f where f.id = folder_id and f.user_id = (select auth.uid())))
  );

drop policy if exists "own messages" on public.messages;
create policy "own messages" on public.messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );

drop policy if exists "own memories" on public.memories;
create policy "own memories" on public.memories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- These run by themselves when a row is added. Nobody needs to call them.
revoke all on function public.handle_new_user(), public.touch_conversation() from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. How much
-- "not valid": rows saved before today aren't checked, so this can't fail on old data.
alter table public.conversations drop constraint if exists conversations_sizes;
alter table public.conversations add constraint conversations_sizes check (
  char_length(title) <= 600 and (share_token is null or share_token ~ '^[0-9a-f]{40}$')) not valid;
alter table public.messages drop constraint if exists messages_sizes;
alter table public.messages add constraint messages_sizes check (
  char_length(content) <= 1500000 and char_length(model) <= 80 and char_length(category) <= 20 and char_length(mode) <= 10) not valid;
alter table public.profiles drop constraint if exists profiles_sizes;
alter table public.profiles add constraint profiles_sizes check (
  char_length(name) <= 200 and char_length(avatar_url) <= 1000 and char_length(tone) <= 40) not valid;

create index if not exists messages_user_created on public.messages (user_id, created_at desc);
create index if not exists folders_user on public.folders (user_id);
create index if not exists conversations_folder on public.conversations (folder_id);

-- Far more than anyone needs, far less than would fill the database. A normal day never comes near these numbers.
create or replace function public.fair_share()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today_rows bigint;
  today_size bigint;
begin
  if tg_table_name = 'messages' and tg_op = 'UPDATE' then
    -- An edited answer. It may not become a way to store what couldn't be added.
    if octet_length(new.content) > octet_length(old.content)
      and (select sum(octet_length(content)) from public.messages where user_id = new.user_id) + octet_length(new.content) > 80000000 then
      raise exception 'no room for more messages' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'messages' then
    select count(*), coalesce(sum(octet_length(content)), 0) into today_rows, today_size
      from public.messages where user_id = new.user_id and created_at > now() - interval '1 day';
    if today_rows >= 3000 or today_size + octet_length(new.content) > 25000000 then
      raise exception 'too many messages saved today' using errcode = 'P0001';
    end if;
    -- All of someone's messages are only added up on an unusual day.
    if today_size > 5000000 and (select sum(octet_length(content)) from public.messages where user_id = new.user_id) > 80000000 then
      raise exception 'no room for more messages' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'conversations' then
    if (select count(*) from public.conversations where user_id = new.user_id) >= 10000 then
      raise exception 'too many chats' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'folders' then
    if (select count(*) from public.folders where user_id = new.user_id) >= 200 then
      raise exception 'too many folders' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'memories' then
    if (select count(*) from public.memories where user_id = new.user_id) >= 200 then
      raise exception 'too many memories' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.fair_share() from public, anon, authenticated;

drop trigger if exists fair_share on public.messages;
create trigger fair_share before insert or update of content on public.messages for each row execute function public.fair_share();
drop trigger if exists fair_share on public.conversations;
create trigger fair_share before insert on public.conversations for each row execute function public.fair_share();
drop trigger if exists fair_share on public.folders;
create trigger fair_share before insert on public.folders for each row execute function public.fair_share();
drop trigger if exists fair_share on public.memories;
create trigger fair_share before insert on public.memories for each row execute function public.fair_share();

-- ---------------------------------------------------------------- 3. Today's counts
create table if not exists public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('chat', 'safe', 'web', 'image', 'voice')),
  used int not null default 0 check (used >= 0),
  primary key (user_id, day, kind)
);
alter table public.usage_daily enable row level security;
revoke all on public.usage_daily from anon, authenticated;
grant select on public.usage_daily to authenticated;
drop policy if exists "see own usage" on public.usage_daily;
create policy "see own usage" on public.usage_daily for select to authenticated using (user_id = (select auth.uid()));

-- One more. There is no way to make a count smaller, so calling this yourself only uses up your own day.
create or replace function public.count_use(p_kind text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  total int;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.usage_daily as u (user_id, day, kind, used) values (me, today, p_kind, 1)
    on conflict (user_id, day, kind) do update set used = least(u.used + 1, 1000000)
    returning u.used into total;
  if total = 1 then
    delete from public.usage_daily where user_id = me and day < today - 7;
  end if;
  return total;
end;
$$;
revoke all on function public.count_use(text) from public, anon;
grant execute on function public.count_use(text) to authenticated;

-- ---------------------------------------------------------------- 4. New accounts
-- TAIZU signs people in with Google. Accounts made with an email address, a phone number or no name at all could be
-- made by the thousand to get around the daily limits, so the database refuses them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'provider' in ('email', 'phone', 'anonymous') or to_jsonb(new) ->> 'is_anonymous' = 'true' then
    raise exception 'TAIZU accounts are made with Google' using errcode = '42501';
  end if;
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 200),
    left(new.raw_user_meta_data ->> 'avatar_url', 1000)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

commit;

-- Tell the API about the new table and function at once.
notify pgrst, 'reload schema';

select 'TAIZU 0006 is ready' as result;
