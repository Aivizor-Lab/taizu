-- TAIZU Phase 1: read-only shared chats.
-- Run once in Supabase: SQL Editor -> New query -> paste this file -> Run.
--
-- A chat is shared only when its owner turns sharing on (share_token is set).
-- Anyone with the link can read that one chat through this function; nothing else becomes public.

create or replace function public.get_shared_chat(p_token text)
returns table (title text, role text, content text, model text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.title, m.role, m.content, m.model, m.created_at
  from public.conversations c
  join public.messages m on m.conversation_id = c.id
  where c.share_token is not null
    and c.share_token = p_token
    and char_length(p_token) >= 20
  order by m.created_at;
$$;

revoke all on function public.get_shared_chat(text) from public;
grant execute on function public.get_shared_chat(text) to anon, authenticated;
