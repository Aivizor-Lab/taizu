"""Checks the user's Supabase sign-in token. No token, no AI."""
import time

import httpx
from fastapi import Header, HTTPException

from app import config

_cache: dict[str, tuple[str, float]] = {}  # token -> (user id, expiry)
last_problem: dict[str, str | None] = {"sign_in": None}  # error type only, for /status
_client = httpx.AsyncClient(timeout=8)


async def current_user(authorization: str = Header(default="")) -> str:
    if config.FAKE_PROVIDERS and authorization == "Bearer test":
        return "test-user"
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Please sign in.")
    hit = _cache.get(token)
    if hit and hit[1] > time.monotonic():
        return hit[0]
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
        raise HTTPException(401, "Your sign-in expired. Please sign in again.")
    if r.status_code != 200:
        last_problem["sign_in"] = f"HTTP {r.status_code}"
        raise HTTPException(503, "TAIZU's sign-in check isn't working right now. Please try again soon.")
    last_problem["sign_in"] = None
    uid = r.json().get("id")
    if not uid:
        raise HTTPException(401, "Your sign-in expired. Please sign in again.")
    _cache[token] = (uid, time.monotonic() + 300)
    return uid


async def user_or_guest(authorization: str = Header(default="")) -> str | None:
    """None for a visitor who isn't signed in. A bad or expired token is still an error."""
    return await current_user(authorization) if authorization.strip() else None
