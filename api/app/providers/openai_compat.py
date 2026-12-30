"""One client for every provider TAIZU uses: they all speak the OpenAI chat format.

Privacy: message text is sent to the provider and streamed back. It is never logged here.
"""
import json
import os
from collections.abc import AsyncIterator

import httpx


class ProviderError(Exception):
    """A provider failed. `cooldown` says how many seconds to skip it."""

    def __init__(self, message: str, cooldown: int = 60):
        super().__init__(message)
        self.cooldown = cooldown


class CutShort(Exception):
    """The answer reached the most a model may write in one go. The router asks it to go on."""


def _cf_url() -> str:
    return f"https://api.cloudflare.com/client/v4/accounts/{os.getenv('CLOUDFLARE_ACCOUNT_ID', '')}/ai/v1/chat/completions"


def _cf_run_url(model: str) -> str:
    # Workers AI's own endpoint; its OpenAI-style one drops images.
    return f"https://api.cloudflare.com/client/v4/accounts/{os.getenv('CLOUDFLARE_ACCOUNT_ID', '')}/ai/run/{model}"


def _has_image(messages: list[dict]) -> bool:
    return any(isinstance(m.get("content"), list) and any(p.get("type") == "image_url" for p in m["content"]) for m in messages)


# name -> (url builder, env var with the key, extra body for every request)
# max_tokens also counts thinking, so models that think get more room or long answers are cut off.
PROVIDERS: dict[str, tuple] = {
    "openrouter": (lambda: "https://openrouter.ai/api/v1/chat/completions", "OPENROUTER_API_KEY", {"max_tokens": 12000}),
    "zai": (lambda: "https://api.z.ai/api/paas/v4/chat/completions", "ZAI_API_KEY", {"max_tokens": 12000}),
    "groq": (lambda: "https://api.groq.com/openai/v1/chat/completions", "GROQ_API_KEY", {}),
    "cloudflare": (_cf_url, "CLOUDFLARE_API_TOKEN", {}),
    "gemini": (lambda: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", "GEMINI_API_KEY", {"reasoning_effort": "low", "max_tokens": 12000}),
}
EFFORT: dict[str, str] = {}  # model -> how much it thinks, from models.json ("effort")
_plain_only: set[str] = set()  # models that refused the extra settings of Fast mode

# Connections stay open for a while: a new one costs a few round trips before the first word.
_client = httpx.AsyncClient(timeout=httpx.Timeout(connect=8, read=40, write=20, pool=8),
                            limits=httpx.Limits(max_connections=200, max_keepalive_connections=40, keepalive_expiry=120))


def _reason(status: int, body: str) -> str:
    """A short cause for /status. Only fixed words: a provider's error text could repeat part of a message."""
    if status == 404 and "data policy" in body.lower():
        return "HTTP 404: blocked by the OpenRouter privacy setting"
    if status == 429:
        low = body.lower()
        if "per-day" in low or "perday" in low:
            return "HTTP 429: free daily limit used up"
        if "perminute" in low:
            return "HTTP 429: too many requests at once"
        if "insufficient balance" in low:
            return "HTTP 429: the provider wants a paid balance"
        if "upstream" in low or "overloaded" in low:
            return "HTTP 429: busy at the provider"
        if "rate limit" in low:
            return "HTTP 429: too many requests at once"
    return f"HTTP {status}"


def has_key(provider: str) -> bool:
    return bool(os.getenv(PROVIDERS[provider][1]))


class _Thoughts:
    """Some models write <think>…</think> before the answer. That part is for them, not for the reader."""

    def __init__(self) -> None:
        self.head, self.state = "", "start"

    def feed(self, piece: str) -> str:
        """What to show of this piece. "" while the model is thinking, or until it's clear whether it does."""
        if self.state == "answer":
            return piece
        self.head += piece
        if self.state == "start":
            seen = self.head.lstrip()
            if seen.startswith("<think>"):
                self.state = "thinking"
            elif "<think>".startswith(seen):
                return ""
            else:
                self.state = "answer"
                return self.head
        end = self.head.find("</think>")
        if end < 0:
            return ""
        self.state = "answer"
        return self.head[end + len("</think>"):].lstrip()

    def rest(self) -> str:
        return self.head if self.state == "start" else ""


def _pause(r: httpx.Response, reason: str) -> int:
    """How long to leave a model alone after an error. The provider's own answer wins."""
    after = r.headers.get("retry-after", "")
    if after.replace(".", "", 1).isdigit():
        return int(min(max(float(after) + 1, 2), 3600))
    if "daily limit" in reason:
        return 3600
    if "at once" in reason:
        return 60  # a per-minute limit: ready again soon
    # 429: out of quota for now. 404: model id changed. 413: this message was too long, the next may not be. Others: short pause.
    return {429: 600, 402: 3600, 404: 3600, 401: 3600, 403: 3600, 413: 2}.get(r.status_code, 60)


async def stream(provider: str, model: str, messages: list[dict], safe: bool, extra: dict | None = None) -> AsyncIterator[str]:
    """Yields the answer in pieces; "" means the model is thinking. extra: settings for this request, such as no thinking in Fast."""
    url_for, key_env, usual = PROVIDERS[provider]
    key = os.getenv(key_env)
    if not key:
        raise ProviderError(f"{provider}: no key", cooldown=3600)
    # max_tokens: some providers (Cloudflare) cut answers short without it.
    base = {"model": model, "messages": messages, "stream": True, "max_tokens": 4096, **usual}
    if model in EFFORT:
        base["reasoning_effort"] = EFFORT[model]
    if provider == "openrouter":
        # Safe mode, and models marked no_retention: only hosts that keep nothing and never train on prompts.
        base["provider"] = {"data_collection": "deny", "zdr": True} if safe else {"allow_fallbacks": True}
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    if provider == "openrouter":
        headers.update({"HTTP-Referer": "https://taizu-six.vercel.app", "X-Title": "TAIZU"})
    url = url_for()
    if provider == "cloudflare" and _has_image(messages):
        url = _cf_run_url(model)
        base, extra = {"messages": messages, "stream": True, "max_tokens": 4096}, None
    extra = extra or {}
    if model in _plain_only:
        extra = {k: v for k, v in extra.items() if k == "max_tokens"}
    try:
        plain = {k: v for k, v in extra.items() if k == "max_tokens"}
        for more in ([extra, plain] if extra != plain else [plain]):
            async with _client.stream("POST", url, json={**base, **more}, headers=headers) as r:
                if r.status_code in (400, 422) and more != plain:
                    continue  # maybe the settings weren't understood: ask again without them
                if r.status_code == 200 and more == plain != extra:
                    _plain_only.add(model)  # that was it: from now on ask the plain way
                if r.status_code != 200:
                    reason = _reason(r.status_code, (await r.aread())[:6000].decode("utf-8", "replace"))
                    raise ProviderError(f"{provider}/{model}: {reason}", cooldown=_pause(r, reason))
                thoughts, cut = _Thoughts(), False
                async for line in r.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    if chunk.get("error"):
                        raise ProviderError(f"{provider}/{model}: stream error")
                    if isinstance(chunk.get("response"), str):  # Workers AI /ai/run format
                        if chunk["response"]:
                            yield chunk["response"]
                        continue
                    choice = (chunk.get("choices") or [{}])[0]
                    delta = choice.get("delta") or {}
                    cut = cut or choice.get("finish_reason") == "length"
                    if delta.get("content"):
                        yield thoughts.feed(delta["content"])
                    elif delta.get("reasoning") or delta.get("reasoning_content"):
                        yield ""  # the model is thinking: alive, nothing to show yet
                if thoughts.rest():
                    yield thoughts.rest()
                if cut:
                    raise CutShort
                return
    except httpx.HTTPError as e:
        raise ProviderError(f"{provider}/{model}: {type(e).__name__}") from None
