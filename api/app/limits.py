"""Fair shares: how much one person can use in a day and at the same moment, so nobody uses up everyone's free quota.

The counts are kept here, where they are quick to check, and in the database, where they survive a restart of this
server. People can read their own counts there, but the database only ever lets them go up (migration 0006). Until that
migration has run, or while the database can't be reached, this server counts by itself.

Something is counted when it starts, given back if TAIZU couldn't do it, and written to the database once it is done.
"""
import asyncio
import datetime as dt
import time
from collections import deque

import httpx

from app import config
from app.auth import User

KINDS = ("chat", "safe", "web", "image", "voice")
GUESTS = "guests"  # visitors share one small count of web searches
RETURNS = 20  # times a day something is given back to one person: enough for a bad day at the AI providers, useless for tricks
AT_ONCE = 3  # answers one person can have in the making
PER_MINUTE = 20  # and start in a minute

_counts: dict[tuple[str, str, str], int] = {}  # (who, day, kind) -> how many
_returned: dict[tuple[str, str], int] = {}  # (who, day) -> how often something was given back
_starts: dict[str, deque[float]] = {}
_known: dict[tuple[str, str], asyncio.Task] = {}  # (user, day) -> reading today's counts from the database
_writing: set[asyncio.Task] = set()
_no_table_until = 0.0
_kept_in = "memory"  # or "database", once it has answered
last_problem: dict[str, str | None] = {"counts": None}  # for /status: status code or error type only
_client = httpx.AsyncClient(timeout=httpx.Timeout(4, connect=2))


def _today() -> str:
    return dt.datetime.now(dt.UTC).date().isoformat()


def most(who: str, kind: str) -> int:
    if kind == "web" and who == GUESTS:
        return config.GUEST_WEB_TOTAL
    return {"chat": config.DAILY_LIMIT, "safe": config.SAFE_DAILY_LIMIT, "web": config.WEB_DAILY_LIMIT,
            "image": config.IMAGE_DAILY_LIMIT, "voice": config.VOICE_DAILY_LIMIT}[kind]


def used(who: str, kind: str) -> int:
    return _counts.get((who, _today(), kind), 0)


def take(who: str, kind: str = "chat") -> bool:
    day = _today()
    if used(who, kind) >= most(who, kind):
        return False
    _counts[(who, day, kind)] = _counts.get((who, day, kind), 0) + 1
    if len(_counts) > 50_000:  # forget old days
        for d in (_counts, _returned, _known):
            for k in [k for k in d if k[1] != day]:
                del d[k]
    return True


def give_back(who: str, kind: str = "chat") -> bool:
    """TAIZU couldn't do it, so it doesn't count against the day."""
    key, back = (who, _today(), kind), (who, _today())
    if _counts.get(key, 0) < 1 or _returned.get(back, 0) >= RETURNS:
        return False
    _counts[key] -= 1
    _returned[back] = _returned.get(back, 0) + 1
    return True


def too_fast(who: str) -> bool:
    """More new requests in a minute than a person sends. A refused one isn't noted, so waiting always helps."""
    now = time.monotonic()
    if len(_starts) > 10_000:
        for k in [k for k, v in _starts.items() if now - v[-1] > 60]:
            del _starts[k]
    mine = _starts.setdefault(who, deque(maxlen=PER_MINUTE))
    if len(mine) == PER_MINUTE and now - mine[0] < 60:
        return True
    mine.append(now)
    return False


# --- the database ---

def _open() -> bool:
    return bool(config.SUPABASE_URL) and not config.FAKE_PROVIDERS and time.monotonic() >= _no_table_until


async def _ask(method: str, path: str, token: str, **kw) -> object | None:
    global _no_table_until, _kept_in
    try:
        r = await _client.request(method, f"{config.SUPABASE_URL}/rest/v1/{path}",
                                  headers={"apikey": config.SUPABASE_ANON_KEY, "Authorization": f"Bearer {token}"}, **kw)
        if r.status_code in (200, 201, 204):
            last_problem["counts"], _kept_in = None, "database"
            return r.json() if r.content else 0
        last_problem["counts"] = f"HTTP {r.status_code}"
        if r.status_code == 404:  # migration 0006 hasn't run yet: look again later
            _no_table_until, _kept_in = time.monotonic() + 600, "memory"
    except (httpx.HTTPError, ValueError) as e:
        last_problem["counts"] = type(e).__name__
    return None


async def _read(user: User, day: str) -> None:
    rows = await _ask("GET", "usage_daily", user.token, params={"select": "kind,used", "day": f"eq.{day}"})
    for row in rows if isinstance(rows, list) else []:
        if row.get("kind") in KINDS and isinstance(row.get("used"), int):
            key = (user.id, day, row["kind"])
            _counts[key] = max(_counts.get(key, 0), row["used"])


def expect(user: User) -> asyncio.Task | None:
    """Starts reading this person's counts, once a day, before they are needed."""
    key = (user.id, _today())
    if key not in _known and _open():
        _known[key] = asyncio.create_task(_read(user, key[1]))
    return _known.get(key)


async def know(user: User) -> None:
    """Waits for them, but not for long: a slow database must not hold up an answer."""
    task = expect(user)
    if task and not task.done():
        await asyncio.wait({task}, timeout=1.5)


def settle(user: User, kind: str) -> None:
    """It is done: the database counts it too. In the background, so nobody waits."""
    if _open():
        task = asyncio.create_task(_ask("POST", "rpc/count_use", user.token, json={"p_kind": kind}))
        _writing.add(task)
        task.add_done_callback(_writing.discard)


def left(user: User) -> dict[str, list[int]]:
    """For the user's own screen: how much of today is used, and how much there is."""
    return {k: [min(used(user.id, k), most(user.id, k)), most(user.id, k)] for k in KINDS}


def report() -> dict:
    """For /status: where the counts are kept, as far as anyone signed in has shown since the last restart, and what went wrong last."""
    return {"kept_in": _kept_in, "last_problem": last_problem["counts"]}
