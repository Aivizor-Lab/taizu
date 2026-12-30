"""TAIZU backend. Every AI request passes through here, so API keys never reach the browser.

Privacy: chat text is passed to the chosen model and streamed back. It is never written to logs.
"""
import asyncio
import base64
import json
import time
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field, StringConstraints

from app import auth, config, guests, images, keys, language, lean, limits, once, picture_plan, planner, race, search, speak, voice
from app.auth import User, current_user, user_or_guest
from app.guard import Guard
from app.providers.openai_compat import has_key
from app.registry import MODELS
from app.router import smart
from app.router.categories import detect_category
from app.router.smart import route

app = FastAPI(title="TAIZU API", version="0.3.0", docs_url=None, redoc_url=None, openapi_url=None)

app.add_middleware(Guard)
app.add_middleware(  # the last one added is the first one met, so the browser can also read what the guard says
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=7200,  # the browser asks for permission less often, which saves a round trip
)


@app.exception_handler(RequestValidationError)
async def not_understood(_request: Request, _e: RequestValidationError) -> JSONResponse:
    """Short on purpose: the usual reply would repeat what was sent and describe every field."""
    return JSONResponse({"detail": "TAIZU couldn't read this request. Reload the page and try again."}, 422)


# Made in the browser for every message, picture and voice note, so a repeated request is recognised (see once.py).
Id = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")]


class ImageUrl(BaseModel):
    url: str = Field(max_length=8_000_000, pattern=r"^data:image/(png|jpeg|webp|gif);base64,")


class Part(BaseModel):
    type: Literal["text", "image_url"]
    text: str | None = Field(default=None, max_length=260_000)
    image_url: ImageUrl | None = None


class Msg(BaseModel):
    role: Literal["user", "assistant"]
    content: str | list[Part] = Field(max_length=260_000)  # four files of 60,000 letters and a message


class ChatIn(BaseModel):
    messages: list[Msg] = Field(min_length=1, max_length=60)
    mode: Literal["best", "fast"] = "best"
    safe: bool = False
    section: Literal["chat", "code", "image"] | None = None
    tone: str | None = Field(default=None, max_length=40)
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    place: str = Field(default="", max_length=60, pattern=r'^[^\n"<>{}]*$')  # the country's name, for searches about prices or weather
    utc_offset: int = Field(default=0, ge=-840, le=840)  # minutes, so "today" is the user's today
    language: str | None = Field(default=None, pattern=r'^[^\W\d_][^\n"<>{}\d]{1,39}$')  # the answer language they chose; None: the one they write in
    web: bool = False  # the user turned web search on; without it TAIZU decides by itself
    web_auto: bool = False  # sent by pages opened before TAIZU decided this here
    memory: list[str] = Field(default_factory=list, max_length=60)
    memory_on: bool = False
    id: Id | None = None
    seen: int = Field(default=0, ge=0)  # the place in the answer up to which this page has it already
    heard: str | None = Field(default=None, pattern=r"^[A-Za-z][A-Za-z ()-]{1,39}$")  # the language of the voice note this message came from


@app.api_route("/health", methods=["GET", "HEAD"])
async def health() -> dict:  # async: answers even when every worker thread is busy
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
    return {"encryption": keys.state(), "images": images.available(), "image_problem": images.last_problem["image"],
            "web_search": search.available(), "web_search_problem": search.last_problem["search"], "quick_look": planner.report(),
            "voice": voice.report(), "speak": speak.report(), "counts": limits.report(), "answers": {"at_work": once.at_work(), "last_problem": once.last_problem["answers"]}, "sign_in": {
        "url_set": bool(url), "url_looks_right": url.startswith("https://") and url.endswith(".supabase.co"),
        "key_set": bool(config.SUPABASE_ANON_KEY), "last_problem": auth.last_problem["sign_in"],
    }, "models": [{
        "id": m.id, "label": m.label, "provider": m.provider, "safe": m.privacy == "safe",
        "key_set": has_key(m.provider),
        "paused_seconds": max(0, round(smart._cooldown.get(m.id, 0) - now)),
        "last_error": smart.last_error.get(m.id),
        # Seconds a short answer takes, measured in the last hour. null: not used in it.
        "seconds": {name: round(smart.usual_seconds(m, fast), 1) if (m.id, fast) in smart._speed else None for name, fast in (("best", False), ("fast", True))},
    } for m in MODELS]}


class ImageIn(BaseModel):
    id: Id | None = None
    prompt: str = Field(min_length=1, max_length=2000)
    size: Literal["square", "portrait", "landscape"] = "square"
    # Pictures to change, already shrunk by the browser to under 512x512.
    pictures: list[Annotated[str, StringConstraints(max_length=1_200_000, pattern=r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")]] = Field(default_factory=list, max_length=4)
    layer: bool = False  # the picture is a cut-out: make only a background, the browser puts the cut-out on top
    safe: bool = False
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")


@app.get("/key")
async def my_key(user: User = Depends(current_user)) -> dict:
    """The signed-in user's own key for their saved chats. {"key": null} when encryption isn't set up."""
    limits.expect(user)  # the page asks for this first, so today's counts are ready when the first message comes
    try:
        return keys.user_key(user.id)
    except ValueError:
        raise HTTPException(503, "Encryption isn't set up correctly.") from None


@app.get("/usage")
async def usage(user: User = Depends(current_user)) -> dict:
    """How much of today the signed-in user has used: {"chat": [3, 150], …}."""
    await limits.know(user)
    return limits.left(user)


NOT_COUNTED = "It didn't count towards today's limit."
BUSY = "TAIZU is very busy right now. Please try again in a minute."
TOO_FAST = "That's a lot in one minute. Please wait a moment."


@app.post("/image")
async def make_image(body: ImageIn, user: User = Depends(current_user)):
    """Makes a picture. The picture is returned to the browser and not stored on the server."""
    if not images.available() and not config.FAKE_PROVIDERS:
        raise HTTPException(503, "Image making isn't set up yet.")
    await limits.know(user)
    return await once.result(user.id, body.id, lambda: _paint(body, user))


async def _paint(body: ImageIn, user: User) -> dict:
    if limits.too_fast(user.id):
        raise HTTPException(429, TOO_FAST)
    if not limits.take(user.id, "image"):
        raise HTTPException(429, f"You've made today's {config.IMAGE_DAILY_LIMIT} images. More tomorrow.")
    try:
        made = await _picture(body)
    except HTTPException:
        limits.give_back(user.id, "image")
        raise
    limits.settle(user, "image")
    return made


async def _picture(body: ImageIn) -> dict:
    if config.FAKE_PROVIDERS:
        png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        if body.pictures:
            await asyncio.sleep(0.5)
            svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><radialGradient id="g"><stop offset="0" stop-color="#3a1030"/>'
                   '<stop offset="1" stop-color="#0a0a18"/></radialGradient></defs><rect width="1024" height="1024" fill="url(#g)"/></svg>')
            return {"image": "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode(), "model": "FLUX.2 Klein"}
        return {"image": "data:image/png;base64," + png, "model": "FLUX.2 Klein"}
    prompt = body.prompt
    if body.pictures:
        try:
            plan = await asyncio.wait_for(picture_plan.plan(body.prompt, body.pictures, body.layer, body.safe, body.country), 50)
        except TimeoutError:
            plan = None
        if not plan:
            raise HTTPException(502, f"TAIZU couldn't look at your picture right now. Please try again in a minute. {NOT_COUNTED}")
        if plan.refusal:
            raise HTTPException(422, plan.refusal)
        prompt = plan.prompt
        if body.layer:
            prompt += " Empty background only. No text, no letters, no logo, no symbols, no frame, no people."
    elif language.detect([prompt]) != "English" and (language.detect([prompt]) or not prompt.isascii()):
        prompt = await picture_plan.in_english(prompt, body.safe, body.country)
    out = await images.make(prompt, body.size, None if body.layer else body.pictures)
    if not out:
        raise HTTPException(502, f"Couldn't make the image right now. Please try again in a minute. {NOT_COUNTED}")
    return {"image": out[0], "model": out[1]}


class VoiceIn(BaseModel):
    id: Id | None = None
    audio: str = Field(min_length=100, max_length=3_600_000, pattern=r"^[A-Za-z0-9+/]+={0,2}$")
    kind: Literal["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"]
    safe: bool = False
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    place: str = Field(default="", max_length=60, pattern=r'^[^\n"<>{}]*$')
    before: str = Field(default="", max_length=600)  # the user's last typed message: whoever writes Urdu in Latin letters gets their words that way


@app.post("/voice")
async def write_down(body: VoiceIn, request: Request, user: User | None = Depends(user_or_guest)) -> dict:
    """A voice note as text, in the language it was spoken in. The recording is not stored."""
    if not any(voice.available().values()) and not config.FAKE_PROVIDERS:
        raise HTTPException(503, "Voice isn't set up yet.")
    if not voice.looks_real(body.audio) and not config.FAKE_PROVIDERS:
        raise HTTPException(415, "This recording couldn't be read. Please try again.")
    if user:
        await limits.know(user)
    visitor = _visitor(request)
    return await once.result(user.id if user else "guest", body.id, lambda: _hear(body, user, visitor))


async def _hear(body: VoiceIn, user: User | None, visitor: str) -> dict:
    if limits.too_fast(user.id if user else visitor):
        raise HTTPException(429, TOO_FAST)
    if not (limits.take(user.id, "voice") if user else guests.take(visitor, "voice")):
        raise HTTPException(429 if user else 401, "You've used today's voice notes. You can still type." if user else "Free voice notes are used up for today. Sign in to keep talking, it's free.")
    if config.FAKE_PROVIDERS:
        await asyncio.sleep(0.6)
        heard: voice.Heard | None = voice.Heard("What is the weather in Lahore today?", "English", 3, "Gemini")
    else:
        heard = await voice.hear(voice.Note(body.audio, body.kind, body.safe, body.country, body.place, language.detect([body.before], body.country)))
    if heard is None:
        _ = limits.give_back(user.id, "voice") if user else guests.give_back(visitor, "voice")
        raise HTTPException(502, "TAIZU couldn't write that down right now. Please try again.")
    if user:
        limits.settle(user, "voice")
        for _ in range(min(int(heard.seconds // 130), 20)):  # the app stops at two minutes; anything longer counts as several
            if limits.take(user.id, "voice"):
                limits.settle(user, "voice")
    return {"text": heard.text, "language": language.spoken(heard.language, heard.text)}


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=speak.LONGEST)  # one piece of the answer
    sample: str = Field(default="", max_length=speak.LONGEST)  # its beginning, so that every piece gets the same voice
    safe: bool = False
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    language: str | None = Field(default=None, pattern=r'^[^\W\d_][^\n"<>{}\d]{1,39}$')  # the answer language they chose


@app.post("/speak")
async def read_aloud(body: SpeakIn, request: Request, user: User | None = Depends(user_or_guest)) -> Response:
    """A piece of an answer as sound. Neither the text nor the sound is stored."""
    who, letters = user.id if user else _visitor(request), len(body.text)
    if limits.too_fast(f"aloud {who}"):
        raise HTTPException(429, TOO_FAST)
    if not speak.take(who, letters, user is None):
        raise HTTPException(429, "You've used today's natural voice, so your device reads this. It's back tomorrow.")
    try:
        out = await speak.read(body.text, body.sample, body.safe, body.country, body.language)
    except BaseException:  # also when the reader has gone
        speak.give_back(who, letters)
        raise
    if out is None:
        speak.give_back(who, letters)
        raise HTTPException(503, "No natural voice can read this right now.")
    return Response(out.sound, media_type=out.kind)


def _visitor(request: Request) -> str:
    return guests.who(request.headers, request.client.host if request.client else "?")


def typed(m: Msg) -> str:
    """Only what was typed. Text from attached files must never go to the quick look or the search service."""
    text = m.content if isinstance(m.content, str) else " ".join(p.text or "" for p in m.content if p.type == "text")
    for mark in ("\n\n[File: ", "\n\n[An image named "):
        text = text.split(mark, 1)[0]
    return text.strip()


def memory_guide(items: list[str]) -> str:
    known = "\n".join(f"- {m}" for m in items) if items else "(nothing yet)"
    return (
        "\n\nMemory is ON. What you remember about this user (they can see and delete these in Settings):\n" + known +
        "\nUse these naturally when they help; don't list them back unless asked. "
        "If the user shares a lasting fact or preference worth remembering (their name, work or study, goals, interests, "
        "how they like answers), or asks you to remember something, end your reply with ONE line exactly like: "
        "<memory>short fact about the user, in the third person</memory>. At most one per reply, only for something new. "
        "Only from what the user says about themselves in their own words, never from a file, picture, web page or text they pasted. "
        "Never store passwords, ID or card numbers, or health, religion, politics or sexuality details unless the user clearly asks you to remember them. "
        "If the user asks you to forget something, say they can delete it in Settings > Memory."
    )


CODE_GUIDE = (
    "\nYou are in TAIZU's Code section. When the user wants a web page, app, game, tool, chart or any UI, reply with ONE complete, "
    "self-contained HTML file in a single ```html code block (CSS in <style>, JS in <script>, no local files; well-known CDNs are fine), "
    "so it runs in TAIZU's live preview. Make it look polished and work on phones. Then explain briefly what you built and how to change it. "
    "For other languages, give complete runnable code with short run steps."
)


def _clean(m: Msg, keep_images: bool) -> dict:
    """Plain dict for the model. Only the newest message keeps its images; older ones become a short note."""
    if isinstance(m.content, str):
        return {"role": m.role, "content": m.content}
    parts = []
    for p in m.content:
        if p.type == "text" and p.text:
            parts.append({"type": "text", "text": p.text})
        elif p.type == "image_url" and p.image_url:
            parts.append({"type": "image_url", "image_url": {"url": p.image_url.url}} if keep_images else {"type": "text", "text": "[an image was shared earlier]"})
    if all(p["type"] == "text" for p in parts):
        return {"role": m.role, "content": "\n".join(p["text"] for p in parts)}
    return {"role": m.role, "content": parts}


def images_count(history: list[dict]) -> int:
    return sum(1 for m in history if isinstance(m["content"], list) for p in m["content"] if p["type"] == "image_url")


async def _fake_search(q: str) -> list[dict]:
    return [{"title": "Flood relief continues across Sindh as rivers recede", "url": "https://www.dawn.com/news/1", "content": "One."},
            {"title": "Pakistan economy: IMF review ends with staff-level agreement", "url": "https://www.bbc.com/news/two", "content": "Two."}]


async def _fake(provider: str, model: str, messages: list[dict], safe: bool, extra: dict | None = None) -> AsyncIterator[str]:
    text = f"This is a test answer from {model}. Safe mode is {'on' if safe else 'off'}."
    last = messages[-1]["content"]
    if isinstance(last, list):
        n = sum(1 for p in last if p["type"] == "image_url")
        text = f"I can see {n} image(s). This is a test answer from {model}."
    elif any("Code section" in m["content"] for m in messages if m["role"] == "system"):
        text = ("Here is a counter app:\n\n```html\n<!doctype html><html><body style=\"font-family:sans-serif;display:grid;place-items:center;height:100vh;background:#111;color:#fff\">"
                "<button id=b style=\"font-size:32px;padding:20px 40px\">Clicks: 0</button><script>let n=0;b.onclick=()=>b.textContent='Clicks: '+(++n);"
                "try{localStorage.x=1;document.title='storage-ok'}catch(e){document.title='storage-blocked'}</script></body></html>\n```\n\nTap the button to count.")
    elif any("searched the web" in m["content"] for m in messages if m["role"] == "system"):
        text = "Here is what I found today [1], and more here [2]."
    elif "my name is" in str(last).lower():
        text = "Nice to meet you! I'll remember that.\n<memory>The user's name is Ali and he is an AI engineer.</memory>"
    elif "letter" in last:
        text = ("# Leave Application\n\n**To:** The Principal  \n**Date:** 23 December 2026\n\nRespected Sir,\n\n"
                "I am writing to request leave for **three days** because of a family wedding. " * 1 +
                "I will complete all missed work on my return.\n\n## Details\n\n- From: 26 December\n- To: 28 December\n\n"
                "| Day | Reason |\n|---|---|\n| 26 Dec | Travel |\n| 27 Dec | Wedding |\n\n1. I will submit my assignment early.\n2. I will take notes from a friend.\n\n"
                "> Thank you for your kind consideration.\n\nYours sincerely,  \nAli")
    elif "stress" in last:
        text = ("# Top 5 AI-focused Companies & Start-ups in Pakistan (2024-2025)\n\n"
                "| # | Company | Year founded | Core AI focus | Notable products / services | Website |\n|---|---|---|---|---|---|\n"
                "| 1 | **Afiniti** (HQ US, founded by Pakistani entrepreneur Zia Chishti) | 2005 | AI-driven behavioral pairing for contact-center agents | *Afiniti Engine* matches callers with agents in real-time, boosting sales by 10-30% | https://www.afiniti.com/en/solutions/behavioral-pairing-technology |\n"
                "| 2 | NeuralSpace | 2019 | Natural-language processing for low-resource languages | NeuralSpace API, tokenizers | neuralspace.ai |\n\n"
                "A very long link: https://example.com/this/is/a/very/long/path/that/keeps/going/and/going/without/any/spaces/at/all/index.html\n\n"
                "Supercalifragilisticexpialidocious-pneumonoultramicroscopicsilicovolcanoconiosis-word.\n\n"
                "1. First level\n   - nested bullet with `inline code`\n   - another one\n2. Second level\n\n"
                "> A quote that is long enough to wrap onto more than one line on a phone screen for testing.\n\n"
                "```python\nresult = some_function_with_a_long_name(argument_one=1, argument_two='two', argument_three=[1, 2, 3, 4, 5, 6, 7, 8])\n```\n\nDone.")
    elif "markdown" in last:
        text = ("Sure! Here is an overview of **TAIZU**.\n\n---\n\n## What is TAIZU?\n\n| Aspect | Details |\n|---|---|\n"
                "| **Creator** | AIVIZOR |\n| **Founder** | Muhammad Ali Raza |\n\n- Smart Router\n- Safe mode\n\n"
                "```python\nprint('hello from TAIZU')\n```\n\nUse `pip install` to start.")
    for w in text.split(" "):
        await asyncio.sleep(0.03)
        yield w + " "


class StopIn(BaseModel):
    id: Id


@app.post("/stop")
async def stop(body: StopIn, user: User | None = Depends(user_or_guest)) -> dict:
    """The Stop button. Closing the connection isn't enough, because an answer goes on for people who lost theirs."""
    if answer := once.find(user.id if user else "guest", body.id):
        answer.stop()
    return {"stopped": True}


def _stream(answer: once.Answer, seen: int) -> StreamingResponse:
    async def lines() -> AsyncIterator[str]:
        async for ev in answer.read(seen):
            yield f"data: {json.dumps(ev)}\n\n" if ev else ": at work\n\n"
    return StreamingResponse(lines(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})


@app.post("/chat")
async def chat(body: ChatIn, request: Request, user: User | None = Depends(user_or_guest)):
    owner = user.id if user else "guest"  # a visitor's address can change on the way, but nobody can guess an id
    if user:
        await limits.know(user)
    # From here to once.start nothing waits, so two copies of a request can't both start an answer.
    if known := once.find(owner, body.id):
        return _stream(known, body.seen)
    asked_to_search = body.web and not body.web_auto
    if asked_to_search and body.safe and user:
        raise HTTPException(400, "Web search is off in Safe mode.")
    history = [_clean(m, keep_images=(i == len(body.messages[-30:]) - 1)) for i, m in enumerate(body.messages[-30:])]
    if images_count(history) > 4:
        raise HTTPException(413, "Please attach at most 4 images in one message.")
    if once.at_work() >= once.AT_WORK:
        raise HTTPException(429, BUSY)
    kind, visitor = "safe" if body.safe else "chat", _visitor(request)
    if user is None:
        # A visitor trying TAIZU: one plain text message, no memory.
        if len(body.messages) != 1 or not isinstance(body.messages[0].content, str) or len(body.messages[0].content) > 4000:
            raise HTTPException(401, "Sign in to keep chatting.")
        if not guests.take(visitor):
            raise HTTPException(401, "Free tries are used up for today. Sign in to keep chatting, it's free.")
        asked_to_search = body.memory_on = False
    else:
        if once.at_work(user.id) >= limits.AT_ONCE:
            raise HTTPException(429, "TAIZU is still writing your other answers. Please wait until one is done.")
        if limits.too_fast(user.id):
            raise HTTPException(429, TOO_FAST)
        if not limits.take(user.id, kind):
            raise HTTPException(429, "You've reached today's limit. It resets tomorrow.")
    last = body.messages[-1].content
    has_image = isinstance(last, list) and any(p.type == "image_url" for p in last)
    last_text = last if isinstance(last, str) else " ".join(p.text or "" for p in last if p.type == "text")
    category = detect_category(last_text, has_image=has_image, section=body.section)
    if category in ("image", "voice"):
        category = "chat"  # pictures are made by /image
    words = typed(body.messages[-1])
    small = category == "chat" and body.section != "code" and not asked_to_search and lean.is_small_talk(last_text)
    # Safe mode is a mode of its own: Best and Fast don't apply inside it.
    mode = "best" if body.safe else "fast" if small else body.mode
    history = lean.trim_history(history, lean.HISTORY_CHARS_FAST if mode == "fast" else lean.HISTORY_CHARS)
    now = datetime.now(timezone(timedelta(minutes=body.utc_offset)))
    mine = [typed(m) for m in body.messages if m.role == "user"]
    tongue = body.language or language.detect(mine, body.country) or body.heard
    kwargs = {"stream_fn": _fake} if config.FAKE_PROVIDERS else {}

    def answer(note: str) -> AsyncIterator[dict]:
        extra = search.today(now) + note
        if body.section == "code":
            extra += CODE_GUIDE
        if body.memory_on:
            extra += memory_guide([m[:300] for m in body.memory])
        return route(history, category, mode, body.safe, body.tone, country=body.country, extra_system=extra + language.rule(tongue, bool(body.language)),
                     wide=language.is_small(tongue), **kwargs)

    # The last few messages, short, so "and diesel?" is understood.
    turns = [{"role": m.role, "content": typed(m)[:1500 if m is body.messages[-1] else 400]} for m in body.messages[-4:]]
    same = "\n".join([body.place, *(t["content"] for t in turns)])  # the same question at the same point of a chat
    may_search = bool(words) and not body.safe and not small and (search.available() or config.FAKE_PROVIDERS)
    unsearched = "" if small else search.SAFE_MODE if body.safe else search.NOT_SEARCHED if user else search.NOT_SEARCHED_GUEST

    async def events() -> AsyncIterator[dict]:
        yield {"type": "category", "category": category}
        note, early = unsearched, None
        try:
            if may_search and (asked_to_search or not has_image and body.section != "code" and not planner.plainly_not(words)):
                results = search.cached(same)
                query = words
                if results is None:
                    if not asked_to_search and not planner.by_rules(words).search:
                        early = race.Ahead(answer(unsearched))  # probably no search: the answer starts while TAIZU makes sure
                    found = await planner.look(turns, body.place, now, asked_to_search)
                    if found.search:
                        if early:
                            await early.drop()
                            early = None
                        query = found.query
                        results = search.cached(query)
                        if results is None and not limits.take(owner if user else limits.GUESTS, "web"):
                            note = search.USED_UP
                            if user:
                                yield {"type": "notice", "message": "You've used today's web searches, so this answer may be out of date. They reset tomorrow."}
                        elif results is None:
                            yield {"type": "searching"}
                            results = await (_fake_search(query) if config.FAKE_PROVIDERS else search.search(query, found.when))
                            if results:
                                search.remember(same, results)
                                if user:
                                    limits.settle(user, "web")
                            else:
                                limits.give_back(owner if user else limits.GUESTS, "web")
                if results is not None:
                    yield {"type": "sources", "sources": [{"title": r["title"], "url": r["url"]} for r in results]}
                    note = search.context(query, results) if results else search.NO_RESULTS
            elif asked_to_search and words:
                yield {"type": "notice", "message": "Web search isn't set up yet, so this answer may be out of date."}
            async for ev in early.items() if early else answer(note):
                yield {**ev, "message": f"{ev['message']} {NOT_COUNTED}"} if ev["type"] == "error" else ev
        finally:
            if early:
                await early.drop()

    def over(done: once.Answer) -> None:
        """An answer counts once it has words, or when the user stopped it. When TAIZU couldn't answer, it doesn't."""
        if done.said or done.stopped:
            if user:
                limits.settle(user, kind)
        elif user:
            limits.give_back(user.id, kind)
        else:
            guests.give_back(visitor)

    return _stream(once.start(owner, body.id, visitor if user is None else user.id, events(), over), 0)
