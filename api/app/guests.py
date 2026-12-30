"""Lets visitors try TAIZU without signing in, without letting anyone drain the free quota.

The browser remembers that it used its message. Here a visitor's address is only counted, scrambled with a random
value that exists in memory and is lost at every restart. It is never stored or logged.
"""
import datetime as dt
import hashlib
import ipaddress
import secrets
from collections.abc import Mapping

from app import config

_salt = secrets.token_bytes(16)
_day = ""
_seen: dict[tuple[str, str], int] = {}  # (who, what) -> how often today
_total: dict[str, int] = {}  # what -> how often today, by all visitors together


def who(headers: Mapping[str, str], client: str) -> str:
    """The visitor's internet address, scrambled."""
    # Render sits behind Cloudflare, which sets this header itself. X-Forwarded-For can be faked by the sender.
    address = headers.get("cf-connecting-ip") or client
    try:
        ip = ipaddress.ip_address(address)
        if ip.version == 6:  # one home or phone owns a whole block of these and could use a new one for every message
            address = str(ip.ipv4_mapped or ipaddress.ip_network((ip, 64), strict=False))
    except ValueError:
        pass
    return hashlib.sha256(_salt + address.encode()).hexdigest()


def _limits(what: str) -> tuple[int, int]:
    return (config.GUEST_VOICE_PER_ADDRESS, config.GUEST_VOICE_TOTAL) if what == "voice" else (config.GUEST_PER_ADDRESS, config.GUEST_DAILY_TOTAL)


def take(visitor: str, what: str = "chat") -> bool:
    """Several people can share one address (mobile networks, homes), so an address gets a few, not one."""
    global _day
    today = dt.date.today().isoformat()
    if today != _day:
        _day = today
        _seen.clear()
        _total.clear()
    each, together = _limits(what)
    if _total.get(what, 0) >= together or _seen.get((visitor, what), 0) >= each:
        return False
    _seen[(visitor, what)] = _seen.get((visitor, what), 0) + 1
    _total[what] = _total.get(what, 0) + 1
    return True


def give_back(visitor: str, what: str = "chat") -> None:
    """TAIZU couldn't answer, so it doesn't count. The total stays: it guards against someone causing failures on purpose."""
    if _seen.get((visitor, what), 0) > 0:
        _seen[(visitor, what)] -= 1
