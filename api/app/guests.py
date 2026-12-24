"""Lets visitors try one message without signing in, without letting anyone drain the free quota.

The browser remembers that it used its message. Here a visitor's address is only counted, scrambled with a random
value that exists in memory and is lost at every restart. It is never stored or logged.
"""
import datetime as dt
import hashlib
import secrets

from fastapi import Request

from app import config

_salt = secrets.token_bytes(16)
_day = ""
_seen: dict[str, int] = {}
_total = 0


def _address(request: Request) -> str:
    # Render sits behind Cloudflare, which sets this header itself. X-Forwarded-For can be faked by the sender.
    return request.headers.get("cf-connecting-ip") or (request.client.host if request.client else "?")


def take(request: Request) -> bool:
    """Several people can share one address (mobile networks, homes), so an address gets a few, not one."""
    global _day, _total
    today = dt.date.today().isoformat()
    if today != _day:
        _day, _total = today, 0
        _seen.clear()
    who = hashlib.sha256(_salt + _address(request).encode()).hexdigest()
    if _total >= config.GUEST_DAILY_TOTAL or _seen.get(who, 0) >= config.GUEST_PER_ADDRESS:
        return False
    _seen[who] = _seen.get(who, 0) + 1
    _total += 1
    return True
