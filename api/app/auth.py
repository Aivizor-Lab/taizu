"""Checks the user's Supabase sign-in token. No token, no AI."""
import time

import httpx
from fastapi import Header, HTTPException

from app import config

_cache: dict[str, tuple[str, float]] = {}  # token -> (user id, expiry)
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
    r = await _client.get(f"{config.SUPABASE_URL}/auth/v1/user",
                          headers={"Authorization": f"Bearer {token}", "apikey": config.SUPABASE_ANON_KEY})
    if r.status_code != 200:
        raise HTTPException(401, "Your sign-in expired. Please sign in again.")
    uid = r.json()["id"]
    _cache[token] = (uid, time.monotonic() + 300)
    return uid
