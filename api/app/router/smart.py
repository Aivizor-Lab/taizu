"""The Smart Router: try the best model, and switch to the next one on delay or failure.

If a model stops in the middle of an answer, the next model continues the same answer,
so the user sees one reply in the same chat.
"""
import asyncio
import time
from collections.abc import AsyncIterator, Callable

from app.providers.openai_compat import ProviderError, has_key
from app.providers.openai_compat import stream as provider_stream
from app.registry import Model, candidates

FIRST_SIGN = 6  # seconds a model gets to show any sign of life (thinking counts)
FIRST_WORD = 25  # seconds it gets to show the first word; code may think for longer
FIRST_WORD_CODE = 60
FIRST_SIGN_IMAGE = 30
_cooldown: dict[str, float] = {}  # model id -> time it may be tried again
_strikes: dict[str, int] = {}  # model id -> failures in a row
last_error: dict[str, str] = {}  # model id -> short reason (never chat text)
PROVEN_FOR = 1800  # a model that finished an answer this recently is trusted when another one fails
PATIENCE = 8  # Best tries models in order of answer quality; after this many seconds without a word, a sure one comes next
_answered: dict[str, float] = {}  # model id -> time of its last finished answer

SYSTEM = (
    "You are TAIZU, an AI assistant. Answer in the language the user writes in, and match their style "
    "(for example Roman Urdu if they write in Roman Urdu). Be clear, warm and accurate; say so when you are not sure. "
    "Use Markdown (headings, lists, tables, code blocks) only when it makes the answer easier to read; keep short answers short.\n"
    "Facts about yourself, use only these and never invent more: TAIZU is a free AI assistant and the first product of AIVIZOR, "
    "which builds AI products for everyday problems. Muhammad Ali Raza, an AI engineer from Pakistan, founded both. "
    "Its mascot is Zu, a fennec fox with red glasses. A Smart Router picks the best AI model for each question, and Safe mode "
    "uses only models whose providers' terms say they don't train on chats. Do not claim which company built the underlying model "
    "unless asked; if asked, say TAIZU uses several open models chosen by its router.\n"
    "TAIZU can make pictures, and can change a picture the user attaches: a new background, colours or style (not photos of real people). "
    "Another part of TAIZU does this, so never say TAIZU can't, and never send the user to another app for it. If such a request reaches you, "
    "ask them to attach the picture and say what to change, for example: change the background to soft red smoke."
)
CONTINUE = "Your previous answer was cut off. Continue it exactly where it stopped. Do not repeat anything or mention the cut."

HOSTS = {"cloudflare": "Cloudflare", "groq": "Groq"}  # shown in Safe mode, where it matters who runs the model

StreamFn = Callable[[str, str, list[dict], bool], AsyncIterator[str]]


def _has_image(msgs: list[dict]) -> bool:
    return any(isinstance(x.get("content"), list) and any(p.get("type") == "image_url" for p in x["content"]) for x in msgs)


def _rest(m: Model, seconds: int, why: str) -> None:
    """Pause a failing model, longer each time in a row (up to an hour), so users don't keep waiting for it."""
    n = _strikes.get(m.id, 0)
    _strikes[m.id] = n + 1
    _cooldown[m.id] = time.monotonic() + min(seconds * 2 ** min(n, 6), 3600)
    last_error[m.id] = why


def _done(m: Model) -> None:
    _answered[m.id] = time.monotonic()
    last_error.pop(m.id, None)
    _strikes.pop(m.id, None)


def _sure_first(models: list[Model]) -> list[Model]:
    """For a user who has waited long enough: first the models that answered recently, then the steady ones,
    each in their usual order."""
    now = time.monotonic()
    return sorted(models, key=lambda m: (now - _answered.get(m.id, -PROVEN_FOR) >= PROVEN_FOR, not m.steady))


def _ready(m: Model, check_keys: bool) -> bool:
    return _cooldown.get(m.id, 0) <= time.monotonic() and (not check_keys or has_key(m.provider))


async def route(messages: list[dict], category: str, mode: str, safe: bool, tone: str | None = None,
                stream_fn: StreamFn = provider_stream, models: list[Model] | None = None,
                country: str | None = None, extra_system: str = "") -> AsyncIterator[dict]:
    """Yields events: {'type':'model'}, {'type':'delta'}, {'type':'switch'}, {'type':'done'} or {'type':'error'}."""
    system = SYSTEM + (f" Tone: {tone}." if tone else "") + extra_system
    convo = [{"role": "system", "content": system}, *messages]
    answer = ""
    used: Model | None = None
    left = candidates(category, mode, safe, models, country)
    asked = time.monotonic()
    while left:
        # Best is for the best answer: a model that refuses at once costs no time, so the next best one is asked.
        if used and (mode == "fast" or time.monotonic() - asked > PATIENCE):
            left = _sure_first(left)
        m = left.pop(0)
        if not _ready(m, check_keys=stream_fn is provider_stream):
            continue
        msgs = convo if not answer else [*convo, {"role": "assistant", "content": answer}, {"role": "user", "content": CONTINUE}]
        chosen = {"type": "switch" if used else "model", "model": m.label, "id": m.id, "safe": m.privacy == "safe"}
        yield {**chosen, "host": HOSTS.get(m.provider, m.provider)} if safe else chosen
        used = m
        gen = stream_fn(m.provider, m.model, msgs, safe or m.no_retention).__aiter__()
        try:
            # Thinking chunks ("") count as signs of life for the first-token timer.
            picture = _has_image(msgs)
            word_by = time.monotonic() + (FIRST_WORD_CODE if category == "code" or picture else FIRST_WORD)
            wait = max(m.first_token, FIRST_SIGN_IMAGE) if picture else max(m.start, FIRST_SIGN)
            if _strikes.get(m.id) and not picture:
                wait = max(wait * 0.6, FIRST_SIGN)  # it failed last time: a shorter chance until it answers again
            first = await asyncio.wait_for(gen.__anext__(), wait)
            spoke = bool(first)
            if first:
                answer += first
                yield {"type": "delta", "text": first}
            async for piece in gen:
                if not piece:
                    if not spoke and time.monotonic() > word_by:
                        raise asyncio.TimeoutError
                    continue
                spoke = True
                answer += piece
                yield {"type": "delta", "text": piece}
            _done(m)
            yield {"type": "done", "model": m.label}
            return
        except StopAsyncIteration:
            if answer:
                yield {"type": "done", "model": m.label}
                return
            _rest(m, 60, "empty answer")
        except asyncio.TimeoutError:
            _rest(m, 300, "too slow to start")
        except ProviderError as e:
            _rest(m, e.cooldown, str(e).split(": ", 1)[-1])
        finally:
            await gen.aclose()
    if answer:
        yield {"type": "done", "model": used.label if used else ""}
    else:
        msg = "Safe mode models are busy right now. Please try again in a minute." if safe else "All models are busy right now. Please try again in a minute."
        yield {"type": "error", "message": msg}
