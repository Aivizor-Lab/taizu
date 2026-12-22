"""TAIZU backend. Every AI request passes through here, so API keys never reach the browser.

Privacy: chat text is passed to the chosen model and streamed back. It is never written to logs.
"""
import asyncio
import json
from collections.abc import AsyncIterator
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app import config, limits
from app import auth
from app.auth import current_user
from app.registry import MODELS
from app.router.categories import detect_category
import time

from app.providers.openai_compat import has_key
from app.router import smart
from app.router.smart import route

app = FastAPI(title="TAIZU API", version="0.2.0", docs_url=None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["Cache-Control"] = "no-store"
    return resp


class Msg(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=32000)


class ChatIn(BaseModel):
    messages: list[Msg] = Field(min_length=1, max_length=60)
    mode: Literal["best", "fast"] = "best"
    safe: bool = False
    section: Literal["chat", "code", "image"] | None = None
    tone: str | None = Field(default=None, max_length=40)
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "taizu-api", "env": config.APP_ENV}


@app.get("/models")
def models() -> dict:
    """Public list for the model menu, including which ones Safe mode can use."""
    return {"models": [{"id": m.id, "label": m.label, "safe": m.privacy == "safe", "best": m.best, "fast": m.fast} for m in MODELS]}


@app.get("/status")
def status() -> dict:
    """Which models are ready. Shows only whether a key is set and the last error code, never keys or chat text."""
    now = time.monotonic()
    url = config.SUPABASE_URL
    return {"sign_in": {
        "url_set": bool(url), "url_looks_right": url.startswith("https://") and url.endswith(".supabase.co"),
        "key_set": bool(config.SUPABASE_ANON_KEY), "last_problem": auth.last_problem["sign_in"],
    }, "models": [{
        "id": m.id, "label": m.label, "provider": m.provider, "safe": m.privacy == "safe",
        "key_set": has_key(m.provider),
        "paused_seconds": max(0, round(smart._cooldown.get(m.id, 0) - now)),
        "last_error": smart.last_error.get(m.id),
    } for m in MODELS]}


@app.get("/route-preview")
def route_preview(text: str) -> dict:
    return {"category": detect_category(text)}


async def _fake(provider: str, model: str, messages: list[dict], safe: bool) -> AsyncIterator[str]:
    text = f"This is a test answer from {model}. Safe mode is {'on' if safe else 'off'}."
    if "markdown" in messages[-1]["content"]:
        text = ("Sure! Here is an overview of **TAIZU**.\n\n---\n\n## What is TAIZU?\n\n| Aspect | Details |\n|---|---|\n"
                "| **Creator** | AIVIZOR |\n| **Founder** | Muhammad Ali Raza |\n\n- Smart Router\n- Safe mode\n\n"
                "```python\nprint('hello from TAIZU')\n```\n\nUse `pip install` to start.")
    for w in text.split(" "):
        await asyncio.sleep(0.03)
        yield w + " "


@app.post("/chat")
async def chat(body: ChatIn, user_id: str = Depends(current_user)):
    if not limits.take(user_id, body.safe):
        raise HTTPException(429, "You've reached today's limit. It resets tomorrow.")
    last = body.messages[-1].content
    category = detect_category(last, section=body.section)
    if category in ("image", "voice"):
        category = "chat"  # image and voice arrive in later steps of Phase 2
    history = [m.model_dump() for m in body.messages[-30:]]
    kwargs = {"stream_fn": _fake} if config.FAKE_PROVIDERS else {}

    async def events():
        yield f"data: {json.dumps({'type': 'category', 'category': category})}\n\n"
        async for ev in route(history, category, body.mode, body.safe, body.tone, country=body.country, **kwargs):
            yield f"data: {json.dumps(ev)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})
