-- 1) Delete my account: removes the signed-in user. Chats, folders, memories, profile and share links go with it (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 2) Users may change only their own settings, never their plan. (Before this, anyone could have set plan = 'pro' on their own profile.)
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, mode, tone, memory_enabled) on public.profiles to authenticated;
