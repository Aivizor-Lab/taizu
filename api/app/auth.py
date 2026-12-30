"""Checks the user's Supabase sign-in token. No token, no AI."""
import asyncio
import base64
import json
import time
from dataclasses import dataclass

import httpx
from fastapi import Header, HTTPException

from app import config

FRESH = 300  # seconds a checked token is used without asking again
USABLE = 1800  # up to this age it is used at once and checked again in the background, so nobody waits for the check
REFUSED = 60  # seconds a refused token is remembered, so sending it again and again doesn't keep Supabase busy
_cache: dict[str, tuple[str, float]] = {}  # token -> (user id, time of the check)
_refused: dict[str, float] = {}
_checking: dict[str, asyncio.Task] = {}
last_problem: dict[str, str | None] = {"sign_in": None}  # error type only, for /status
_client = httpx.AsyncClient(timeout=8)

EXPIRED = "Your sign-in expired. Please sign in again."


@dataclass(frozen=True)
class User:
    id: str
    token: str = ""  # their own token: the database lets it reach their own rows only


def _plausible(token: str) -> bool:
    """A cheap look before Supabase is asked: a sign-in token has three parts, belongs to someone and hasn't run out."""
    parts = token.split(".")
    if len(token) > 8000 or len(parts) != 3:
        return False
    try:
        claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
    except ValueError:
        return False
    if not isinstance(claims, dict) or not claims.get("sub"):
        return False
    runs_out = claims.get("exp")
    return isinstance(runs_out, (int, float)) and runs_out > time.time() - 60


async def current_user(authorization: str = Header(default="")) -> User:
    if config.FAKE_PROVIDERS and authorization == "Bearer test":
        return User("test-user", "test")
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Please sign in.")
    hit = _cache.get(token)
    age = time.monotonic() - hit[1] if hit else USABLE
    if age < USABLE:
        if age > FRESH and token not in _checking:
            _checking[token] = asyncio.create_task(_again(token))
        return User(hit[0], token)
    if not _plausible(token) or time.monotonic() - _refused.get(token, -REFUSED) < REFUSED:
        raise HTTPException(401, EXPIRED)
    return User(await _check(token), token)


async def _again(token: str) -> None:
    try:
        await _check(token)
    except HTTPException as e:
        if e.status_code == 401:
            _cache.pop(token, None)  # signed out or deleted: the next request is refused
    finally:
        _checking.pop(token, None)


async def _check(token: str) -> str:
    if not config.SUPABASE_URL:
        raise HTTPException(503, "Sign-in is not set up on the server.")
    try:
        r = await _client.get(f"{config.SUPABASE_URL}/auth/v1/user",
                              headers={"Authorization": f"Bearer {token}", "apikey": config.SUPABASE_ANON_KEY})
    except (httpx.HTTPError, ValueError) as e:
        # Bad SUPABASE_URL / key on the server, or Supabase unreachable. Never crash without an answer.
        last_problem["sign_in"] = type(e).__name__
        raise HTTPException(503, "TAIZU's sign-in check isn't working right now. Please try again soon.") from None
    if r.status_code in (401, 403):
        last_problem["sign_in"] = f"HTTP {r.status_code}" if r.status_code == 401 and "apikey" in r.text.lower() else None
        _forget_old()
        _refused[token] = time.monotonic()
        raise HTTPException(401, EXPIRED)
    if r.status_code != 200:
        last_problem["sign_in"] = f"HTTP {r.status_code}"
        raise HTTPException(503, "TAIZU's sign-in check isn't working right now. Please try again soon.")
    last_problem["sign_in"] = None
    uid = r.json().get("id")
    if not uid:
        raise HTTPException(401, EXPIRED)
    _forget_old()
    _cache[token] = (uid, time.monotonic())
    return uid


def _forget_old() -> None:
    now = time.monotonic()
    if len(_cache) > 5000:
        for k in [k for k, v in _cache.items() if now - v[1] > USABLE]:
            del _cache[k]
    if len(_refused) > 2000:
        _refused.clear()


async def user_or_guest(authorization: str = Header(default="")) -> User | None:
    """None for a visitor who isn't signed in. A bad or expired token is still an error."""
    return await current_user(authorization) if authorization.strip() else None
