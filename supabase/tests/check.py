"""Talks to the test database the way the website does: as a visitor, or as one signed-in person.

`before` puts in what two people had saved before the newest migration. `after` checks that the app still works, and
that everything a curious or angry person could try is refused.
"""
import subprocess
import sys

ALI, BANO = "00000000-0000-0000-0000-00000000000a", "00000000-0000-0000-0000-00000000000b"
OLD, NEW, MINE, FOLDER, ROW = (f"10000000-0000-0000-0000-00000000000{i}" for i in range(1, 6))
LINK = "ab" * 20
results: list[bool] = []


def sql(query: str, who: str | None = None, user: str = "authenticator") -> str:
    """What the database answers, or "ERR …"."""
    if user == "authenticator":
        query = f"set role {'authenticated' if who else 'anon'}; select set_config('request.jwt.claim.sub', '{who or ''}', false); {query}"
    r = subprocess.run(["psql", "-U", user, "-v", "ON_ERROR_STOP=1", "-qAtc", query], capture_output=True, text=True)
    if r.returncode:
        return "ERR " + r.stderr.strip().splitlines()[0]
    lines = r.stdout.rstrip("\n").split("\n")
    return "\n".join(lines[1:] if user == "authenticator" else lines).strip()


def check(name: str, got: str, want) -> None:
    ok = want(got) if callable(want) else got == want
    results.append(ok)
    print("ok  " if ok else "BAD ", name, "" if ok else f"-> {got[:200]!r}")


refused = lambda g: "permission denied" in g or "row-level security" in g
says = lambda word: lambda g: g.startswith("ERR") and word in g


def join(meta: str, anonymous: str = "false") -> str:
    """A new account, the way Supabase's sign-in server adds it."""
    return sql(f"""set role supabase_auth_admin; insert into auth.users (email, raw_app_meta_data, raw_user_meta_data, is_anonymous)
        values ('new@example.com', '{meta}', '{{"name": "{'N' * 300}", "avatar_url": "{'h' * 3000}"}}', {anonymous}) returning id""", user="super")


def before() -> None:
    sql(f"""set role supabase_auth_admin; insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
        ('{ALI}', 'a@example.com', '{{"provider": "google"}}', '{{"full_name": "Ali"}}'), ('{BANO}', 'b@example.com', '{{"provider": "google"}}', '{{"name": "Bano"}}')""", user="super")
    check("a chat from before", sql(f"insert into conversations (id, title) values ('{OLD}', 'old') returning title", ALI), "old")
    check("a folder from before", sql(f"insert into folders (id, name) values ('{FOLDER}', 'Work') returning name", ALI), "Work")
    check("messages from before", sql(f"insert into messages (conversation_id, role, content) select '{OLD}', 'user', 'm' || i from generate_series(1, 30) i; select count(*) from messages", ALI), "30")
    check("a shared link from before", sql(f"update conversations set share_token = '{LINK}' where id = '{OLD}' returning share_token", ALI), LINK)


def after() -> None:
    print("The app works, the way it writes")
    check("new chat in a folder", sql(f"insert into conversations (id, title, folder_id) values ('{NEW}', 't', '{FOLDER}') returning id, title, updated_at is not null, folder_id, share_token", ALI), f"{NEW}|t|t|{FOLDER}|")
    check("new message", sql(f"insert into messages (id, conversation_id, role, content, model, category, mode) values ('{ROW}', '{NEW}', 'user', 'hello', 'm', 'chat', 'best')", ALI), "")
    check("sent twice, saved once", sql(f"insert into messages (id, conversation_id, role, content) values ('{ROW}', '{NEW}', 'user', 'hello')", ALI), says("duplicate key"))
    check("edit an answer", sql(f"update messages set content = 'edited and longer' where id = '{ROW}' returning content", ALI), "edited and longer")
    check("rename a folder", sql(f"update folders set name = 'Work 2' where id = '{FOLDER}' returning name", ALI), "Work 2")
    check("take a chat out of it", sql(f"update conversations set folder_id = null where id = '{NEW}' returning id", ALI), NEW)
    check("newest chat first", sql("select id from conversations order by updated_at desc limit 1", ALI), NEW)
    check("memory", sql("insert into memories (content) values ('Likes tea') returning content", ALI), "Likes tea")
    check("memory, encrypted later", sql("update memories set content = 'tz1:x' returning content", ALI), "tz1:x")
    check("settings", sql(f"update profiles set tone = 'concise', memory_enabled = false where id = '{ALI}' returning tone", ALI), "concise")
    check("download my data", sql("select count(*) from (select id, name, created_at from folders) f, (select id, title, folder_id, section, created_at, updated_at from conversations) c", ALI), "2")
    check("a shared chat opens for a visitor", sql(f"select count(*) from get_shared_chat('{LINK}')"), "30")
    check("counting", sql("select count_use('chat'); select count_use('chat'); select count_use('image')", ALI), "1\n2\n1")
    check("reading the counts", sql("select kind, used from usage_daily order by kind", ALI), "chat|2\nimage|1")

    print("A visitor gets nothing")
    for table in ("profiles", "folders", "conversations", "messages", "memories", "usage_daily"):
        check(f"read {table}", sql(f"select * from {table}"), refused)
    check("write", sql("insert into conversations (title) values ('x')"), refused)
    check("guess a shared link", sql("select count(*) from get_shared_chat('abc')"), "0")
    for call in ("delete_my_account()", "count_use('chat')", "touch_conversation()", "handle_new_user()", "fair_share()"):
        check(f"call {call}", sql(f"select {call}"), says(""))

    print("Someone else gets nothing of Ali's")
    check("read", sql("select (select count(*) from conversations), (select count(*) from messages), (select count(*) from folders), (select count(*) from memories), (select count(*) from usage_daily)", BANO), "0|0|0|0|0")
    check("other profiles", sql("select name from profiles", BANO), "Bano")
    check("change a chat", sql(f"update conversations set title = 'hacked' where id = '{OLD}' returning id", BANO), "")
    check("delete messages", sql(f"delete from messages where conversation_id = '{OLD}' returning id", BANO), "")
    check("write into a chat", sql(f"insert into messages (conversation_id, role, content) values ('{OLD}', 'user', 'x')", BANO), refused)
    check("use a folder", sql(f"insert into conversations (title, folder_id) values ('x', '{FOLDER}')", BANO), refused)
    sql(f"insert into conversations (id, title) values ('{MINE}', 'mine')", BANO)
    check("move a chat into a folder", sql(f"update conversations set folder_id = '{FOLDER}' where id = '{MINE}'", BANO), refused)
    check("write under another name", sql(f"insert into conversations (title, user_id) values ('x', '{ALI}')", BANO), refused)
    check("give a chat away", sql(f"update conversations set user_id = '{ALI}'", BANO), refused)

    print("Nobody can bend the rules")
    check("become Pro", sql(f"update profiles set plan = 'pro' where id = '{BANO}'", BANO), refused)
    check("delete the profile", sql("delete from profiles", BANO), refused)
    check("empty a table", sql("truncate messages", BANO), refused)
    check("change dates", sql("update messages set created_at = now() - interval '2 days'", ALI), refused)
    check("make a link that can be guessed", sql("update conversations set share_token = 'abc'", BANO), says("conversations_sizes"))
    for q in ("update usage_daily set used = 0", "delete from usage_daily", "insert into usage_daily (user_id, day, kind, used) values (auth.uid(), current_date, 'web', 0)"):
        check(f"count less: {q[:22]}", sql(q, ALI), refused)
    check("count something unknown", sql("select count_use('hack')", ALI), says("check constraint"))

    print("Nobody can fill the database")
    check("a message without end", sql(f"insert into messages (conversation_id, role, content) values ('{NEW}', 'user', repeat('x', 1500001))", ALI), says("messages_sizes"))
    check("a title without end", sql("insert into conversations (title) values (repeat('x', 601))", ALI), says("conversations_sizes"))
    check("rows without end", sql(f"insert into messages (conversation_id, role, content) select '{NEW}', 'user', 'x' from generate_series(1, 4000)", ALI), says("too many messages"))
    check("too much in a day", sql(f"insert into messages (conversation_id, role, content) select '{NEW}', 'user', repeat('x', 1400000) from generate_series(1, 30)", ALI), says("too many messages"))
    check("folders without end", sql("insert into folders (name) select 'f' from generate_series(1, 300)", ALI), says("too many folders"))
    check("memories without end", sql("insert into memories (content) select 'f' from generate_series(1, 300)", ALI), says("too many memories"))
    check("a busy, honest day", sql(f"insert into messages (conversation_id, role, content) select '{NEW}', 'user', repeat('x', 3000) from generate_series(1, 400); select count(*) from messages", ALI), "431")
    end = ""
    for _ in range(6):  # a lot every day, for days
        end = end or sql(f"insert into messages (conversation_id, role, content) select '{NEW}', 'user', repeat('x', 1200000) from generate_series(1, 18)", ALI)
        sql("update messages set created_at = created_at - interval '2 days'", user="super")
    check("a lot every day", end, says("no room"))
    check("growing old messages", sql("update messages set content = repeat('y', 1400000)", ALI), says("no room"))
    check("others still have room", sql(f"insert into messages (conversation_id, role, content) values ('{MINE}', 'user', 'hi')", BANO), "")

    print("Accounts")
    new = join('{"provider": "google", "providers": ["google"]}')
    check("Google, even with a very long name", new, lambda g: len(g) == 36)
    check("and a profile", sql("select length(name), length(avatar_url), plan from profiles", new), "200|1000|free")
    for provider in ("email", "phone", "anonymous"):
        check(f"no accounts by {provider}", join(f'{{"provider": "{provider}"}}'), says("made with Google"))
    check("no nameless accounts", join("{}", "true"), says("made with Google"))
    check("delete my account", sql("select delete_my_account()", ALI), "")
    left = ", ".join(f"(select count(*) from {t} where user_id = '{ALI}')" for t in ("conversations", "messages", "folders", "memories", "usage_daily"))
    check("nothing is left of it", sql(f"select (select count(*) from auth.users where id = '{ALI}'), (select count(*) from profiles where id = '{ALI}'), {left}", user="super"), "0|0|0|0|0|0|0")

    print("A table added later isn't open by accident")
    sql("create table public.later (x int); insert into later values (1)", user="owner_")
    check("for a visitor", sql("select * from later"), refused)
    check("for a signed-in person", sql("select * from later", BANO), refused)


{"before": before, "after": after}[sys.argv[1]]()
print(f"{sum(results)} of {len(results)} as expected")
sys.exit(not all(results))
