"""Per-user keys for encrypting saved chats.

The browser encrypts chat text before it reaches the database. Each user's key is derived here from ENCRYPTION_KEY,
which exists only on this server. So the database alone can't be read.

ENCRYPTION_KEY must never change or be lost: chats encrypted with it can't be opened without it.
"""
import base64
import hashlib
import hmac
import os

MIN_LENGTH = 32


def _master() -> bytes | None:
    raw = os.getenv("ENCRYPTION_KEY", "").strip()
    return raw.encode() if len(raw) >= MIN_LENGTH else None


def _mac(master: bytes, text: str) -> bytes:
    return hmac.new(master, text.encode(), hashlib.sha256).digest()


def state() -> str:
    """For /status: never the key itself."""
    if not os.getenv("ENCRYPTION_KEY", "").strip():
        return "off"
    return "on" if _master() else "key too short"


def user_key(user_id: str) -> dict:
    master = _master()
    if master is None:
        if state() != "off":
            raise ValueError("ENCRYPTION_KEY is too short")
        return {"key": None, "kid": None}
    return {
        "key": base64.b64encode(_mac(master, f"taizu:user-key:v1:{user_id}")).decode(),
        "kid": _mac(master, "taizu:key-id:v1").hex()[:8],  # names the key, reveals nothing about it
    }
