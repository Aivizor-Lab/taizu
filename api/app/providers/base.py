"""Every AI provider (OpenRouter, Z.ai, Gemini, Groq, Cloudflare) implements this shape.

Adding a provider means one new file here; the rest of TAIZU does not change.
"""
from collections.abc import AsyncIterator
from typing import Protocol


class ChatProvider(Protocol):
    name: str

    async def stream(self, model: str, messages: list[dict]) -> AsyncIterator[str]:
        """Yield the answer piece by piece."""
        ...

    async def healthy(self) -> bool:
        """False when the provider is down or out of quota."""
        ...
