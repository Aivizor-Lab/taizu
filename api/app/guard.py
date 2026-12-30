"""What every request meets first: how often, how large, and who is asking.

It works on the raw connection. So a flood, a huge upload, or a request with a false sign-in is turned away before it
takes memory, wakes the database or reaches an AI provider.
"""
import asyncio
import json
import time

from fastapi import HTTPException
from starlette.datastructures import Headers, MutableHeaders

from app import auth, guests

KB = 1024
# The most a request may send. Pictures and recordings come from signed-in people; a visitor sends one short message or voice note.
MOST = {"/chat": 14_000 * KB, "/image": 5_200 * KB, "/voice": 3_600 * KB, "/speak": 12 * KB}
MOST_GUEST = {"/chat": 48 * KB, "/voice": 700 * KB, "/speak": 12 * KB}
OTHERWISE = 4 * KB
SLOWEST, SLOWEST_GUEST = 120, 30  # seconds to send it: phones on a weak connection need time, but not forever
TOGETHER = 140_000 * KB  # everything being received or answered at one moment, so many large requests can't fill the memory
PER_MINUTE = 1200  # requests from one internet address. High, because a mobile network can put many people behind one
FALSE_SIGN_INS = 60  # in ten minutes, from one address

HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Strict-Transport-Security": "max-age=31536000",
}

_windows: dict[tuple[str, int], list[float]] = {}  # (who, seconds) -> [when it began, how many since]


def _too_many(who: str, seconds: int, most: int, add: int = 1) -> bool:
    now = time.monotonic()
    if len(_windows) > 20_000:
        for k in [k for k, w in _windows.items() if now - w[0] > k[1]]:
            del _windows[k]
    w = _windows.setdefault((who, seconds), [now, 0])
    if now - w[0] > seconds:
        w[:] = [now, 0]
    w[1] += add
    return w[1] > most


class Guard:
    def __init__(self, app):
        self.app, self.held = app, 0

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def answer(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).update(HEADERS)
            await send(message)

        async def refuse(status: int, why: str) -> None:
            body = json.dumps({"detail": why}).encode()
            head = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
            await answer({"type": "http.response.start", "status": status, "headers": head})
            await answer({"type": "http.response.body", "body": body})

        headers, path = Headers(scope=scope), scope["path"]
        who = guests.who(headers, (scope.get("client") or ("?",))[0])
        if path != "/health" and _too_many(who, 60, PER_MINUTE):
            return await refuse(429, "Too many requests from this network. Please wait a minute.")
        if scope["method"] != "POST":
            return await self.app(scope, receive, answer)

        token = headers.get("authorization", "")
        if token.strip():
            if _too_many(who, 600, FALSE_SIGN_INS, add=0):
                return await refuse(429, "Too many failed sign-ins from this network. Please wait a few minutes.")
            try:
                await auth.current_user(token)  # before the body is read; the endpoint then finds it already checked
            except HTTPException as e:
                if e.status_code == 401:
                    _too_many(who, 600, FALSE_SIGN_INS)
                return await refuse(e.status_code, e.detail)
        most, time_left = (MOST.get(path, OTHERWISE), SLOWEST) if token.strip() else (MOST_GUEST.get(path, OTHERWISE), SLOWEST_GUEST)
        too_large = "This is too large to send. Use fewer or smaller files." if token.strip() else "This message is too long. Sign in to send longer ones."
        said = headers.get("content-length", "")
        if said.isdigit() and int(said) > most:
            return await refuse(413, too_large)
        body, more, size = bytearray(), True, 0
        try:
            async with asyncio.timeout(time_left):
                while more:
                    message = await receive()
                    if message["type"] == "http.disconnect":
                        return
                    piece = message.get("body", b"")
                    size += len(piece)
                    self.held += len(piece)
                    if size > most:
                        return await refuse(413, too_large)
                    if self.held > TOGETHER:
                        return await refuse(429, "TAIZU is very busy right now. Please try again in a minute.")
                    body += piece
                    more = message.get("more_body", False)
            whole: bytes | None = bytes(body)
            del body

            async def again():
                nonlocal whole
                if whole is None:
                    return await receive()  # from here on it only tells when the reader has gone
                data, whole = whole, None
                return {"type": "http.request", "body": data, "more_body": False}

            await self.app(scope, again, answer)
        except TimeoutError:
            if more:
                return await refuse(408, "Your connection was too slow for this. Please try again.")
            raise
        finally:
            self.held -= size
