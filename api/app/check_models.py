"""Run `python -m app.check_models` (with keys set) to see which registry models really exist."""
import asyncio
import os

import httpx

from app.registry import MODELS

LISTS = {
    "openrouter": ("https://openrouter.ai/api/v1/models", None),
    "groq": ("https://api.groq.com/openai/v1/models", "GROQ_API_KEY"),
    "zai": ("https://api.z.ai/api/paas/v4/models", "ZAI_API_KEY"),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai/models", "GEMINI_API_KEY"),
}


async def main() -> None:
    async with httpx.AsyncClient(timeout=20) as c:
        found: dict[str, set[str]] = {}
        for p, (url, env) in LISTS.items():
            try:
                h = {"Authorization": f"Bearer {os.getenv(env, '')}"} if env else {}
                found[p] = {m["id"].removeprefix("models/") for m in (await c.get(url, headers=h)).json().get("data", [])}
            except Exception as e:  # noqa: BLE001
                print(f"{p}: could not list models ({e})")
        for m in MODELS:
            ok = "?" if m.provider not in found else ("ok" if m.model in found[m.provider] else "MISSING")
            print(f"{ok:8} {m.provider:11} {m.model}")


asyncio.run(main())
