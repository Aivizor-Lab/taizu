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

_client = httpx.AsyncClient(timeout=httpx.Timeout(connect=8, read=40, write=20, pool=8))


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


async def stream(provider: str, model: str, messages: list[dict], safe: bool) -> AsyncIterator[str]:
    url_for, key_env, extra = PROVIDERS[provider]
    key = os.getenv(key_env)
    if not key:
        raise ProviderError(f"{provider}: no key", cooldown=3600)
    # max_tokens: some providers (Cloudflare) cut answers short without it.
    body = {"model": model, "messages": messages, "stream": True, "max_tokens": 4096, **extra}
    if model in EFFORT:
        body["reasoning_effort"] = EFFORT[model]
    if provider == "openrouter":
        # Safe mode, and models marked no_retention: only hosts that keep nothing and never train on prompts.
        body["provider"] = {"data_collection": "deny", "zdr": True} if safe else {"allow_fallbacks": True}
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    if provider == "openrouter":
        headers.update({"HTTP-Referer": "https://taizu-six.vercel.app", "X-Title": "TAIZU"})
    url = url_for()
    if provider == "cloudflare" and _has_image(messages):
        url = _cf_run_url(model)
        body = {"messages": messages, "stream": True, "max_tokens": 4096}
    try:
        async with _client.stream("POST", url, json=body, headers=headers) as r:
            if r.status_code != 200:
                reason = _reason(r.status_code, (await r.aread())[:6000].decode("utf-8", "replace"))
                # 429: out of quota for now. 404: model id changed. Others: short pause.
                cool = {429: 600, 402: 3600, 404: 3600, 401: 3600, 403: 3600}.get(r.status_code, 60)
                if "daily limit" in reason:
                    cool = 3600
                elif "at once" in reason:
                    cool = 60  # a per-minute limit: ready again soon
                raise ProviderError(f"{provider}/{model}: {reason}", cooldown=cool)
            async for line in r.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    return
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
                choices = chunk.get("choices") or [{}]
                delta = choices[0].get("delta") or {}
                piece = delta.get("content")
                if piece:
                    yield piece
                elif delta.get("reasoning") or delta.get("reasoning_content"):
                    yield ""  # the model is thinking: alive, nothing to show yet
    except httpx.HTTPError as e:
        raise ProviderError(f"{provider}/{model}: {type(e).__name__}") from None
