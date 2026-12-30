"""Two ways to save waiting: start the next attempt beside a slow one, and start work before it's sure to be needed."""
import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import TypeVar

T = TypeVar("T")


class NoneAnswered(Exception):
    pass


async def first(attempts: list[Callable[[], Awaitable[T]]], gap: float) -> T:
    """The result of the first attempt that succeeds. Each starts `gap` seconds after the last, or at once when one fails."""
    waiting = list(attempts)
    running: set[asyncio.Future] = set()
    try:
        while waiting or running:
            if waiting:
                running.add(asyncio.ensure_future(waiting.pop(0)()))
            done, running = await asyncio.wait(running, timeout=gap if waiting else None, return_when=asyncio.FIRST_COMPLETED)
            for t in done:
                if not t.cancelled() and t.exception() is None:
                    return t.result()
        raise NoneAnswered
    finally:
        for t in running:
            t.cancel()
        await asyncio.gather(*running, return_exceptions=True)


class Ahead:
    """Runs an async generator in the background, so its first items are ready when they are wanted."""

    def __init__(self, items: AsyncIterator[T]):
        self._ready: asyncio.Queue = asyncio.Queue()
        self._task = asyncio.create_task(self._run(items))

    async def _run(self, items: AsyncIterator[T]) -> None:
        try:
            async for x in items:
                self._ready.put_nowait((x,))
        finally:
            self._ready.put_nowait(None)
            await items.aclose()

    async def items(self) -> AsyncIterator[T]:
        while (x := await self._ready.get()) is not None:
            yield x[0]

    async def drop(self) -> None:
        self._task.cancel()
        await asyncio.gather(self._task, return_exceptions=True)
