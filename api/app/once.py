"""One request, one answer, however often the request arrives.

The browser gives every message an id. An answer is written here in the background, not inside the connection that
asked for it. So when a phone loses its connection, or a page sends the same message again, the answer goes on, is
picked up where it stopped, and is neither written nor counted twice.

Answers live only in this server's memory. They are forgotten two minutes after they end.
"""
import asyncio
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import TypeVar

T = TypeVar("T")

KEEP = 120  # seconds a finished answer can still be picked up
ALONE = 90  # seconds an answer goes on while nobody is connected
PULSE = 10  # seconds of silence after which the reader gets a sign of life
AT_WORK = 80  # answers being written at the same time, for everyone together: more would be too much for one small server
MOST = 400  # answers kept at the same time
MOST_RESULTS = 60  # pictures are large
SORRY = "Something went wrong on TAIZU's server. Please try again."
last_problem: dict[str, str | None] = {"answers": None}  # for /status: the type of the last unexpected error


@dataclass
class _Part:
    """An event, or the text written since the last event."""
    start: int
    event: dict | None
    text: str = ""

    @property
    def end(self) -> int:
        return self.start + (1 if self.event else len(self.text))


class Answer:
    """An answer being written. Every place in it has a number, so a reader can come back to where it was."""

    def __init__(self, who: str, items: AsyncIterator[dict], when_over: Callable[["Answer"], None], alone: float):
        self.who = who
        self.at = 0  # the place after the newest word
        self.said = False  # it has shown at least one word
        self.stopped = False  # by the person who asked
        self.over = self.whole = False  # nothing more comes; it came to its own end
        self.ended = 0.0
        self._parts: list[_Part] = []
        self._waiting: set[asyncio.Future] = set()
        self._readers = 0
        self._alone, self._timer = alone, None
        self._task = asyncio.create_task(self._write(items, when_over))

    async def _write(self, items: AsyncIterator[dict], when_over: Callable[["Answer"], None]) -> None:
        try:
            async for ev in items:
                self.add(ev)
            self.whole = True
        except Exception as e:  # noqa: BLE001  whatever happens, the reader gets an end
            last_problem["answers"] = type(e).__name__
            self.add({"type": "error", "message": SORRY})
            self.whole = True
        finally:
            self.over, self.ended = True, time.monotonic()
            when_over(self)
            self._wake()
            await items.aclose()

    def add(self, ev: dict) -> None:
        if ev["type"] == "delta":
            if not ev["text"]:
                return
            self.said = True
            if self._parts and not self._parts[-1].event:
                self._parts[-1].text += ev["text"]
            else:
                self._parts.append(_Part(self.at, None, ev["text"]))
        else:
            self._parts.append(_Part(self.at, ev))
        self.at = self._parts[-1].end
        self._wake()

    def _wake(self) -> None:
        for f in self._waiting:
            if not f.done():
                f.set_result(None)

    async def _news(self) -> bool:
        f = asyncio.get_running_loop().create_future()
        self._waiting.add(f)
        try:
            await asyncio.wait_for(f, PULSE)
            return True
        except TimeoutError:
            return False
        finally:
            self._waiting.discard(f)

    async def read(self, seen: int = 0) -> AsyncIterator[dict | None]:
        """Everything after place `seen`, then what is still being written. None: silent for a while, but at work."""
        at, i = seen if seen <= self.at else 0, 0
        self._readers += 1
        if self._timer:
            self._timer.cancel()
            self._timer = None
        try:
            while True:
                while i < len(self._parts):
                    part = self._parts[i]
                    if part.end > at:
                        ev = part.event or {"type": "delta", "text": part.text[at - part.start:]}
                        at = part.end
                        yield {**ev, "n": at}  # meanwhile this part may have grown, so it is looked at again
                    elif i + 1 < len(self._parts):
                        i += 1
                    else:
                        break
                if self.over:
                    return
                if not await self._news():
                    yield None
        finally:
            self._readers -= 1
            if not self._readers and not self.over:
                if self._alone:
                    self._timer = asyncio.get_running_loop().call_later(self._alone, self._task.cancel)
                else:
                    self._task.cancel()

    def stop(self) -> None:
        """The person pressed Stop."""
        self.stopped = True
        self._task.cancel()


_answers: dict[tuple[str, str], Answer] = {}


def find(owner: str, id_: str | None) -> Answer | None:
    answer = _answers.get((owner, id_)) if id_ else None
    return answer if answer and (answer.whole or not answer.over) else None


def start(owner: str, id_: str | None, who: str, items: AsyncIterator[dict], when_over: Callable[[Answer], None]) -> Answer:
    """owner and id_ find it again; who is counted for it. Without an id (a page opened before ids existed)
    nobody can come back, so the answer ends with its connection."""
    now = time.monotonic()
    for ended, k in sorted((a.ended, k) for k, a in _answers.items() if a.over):
        if now - ended > KEEP or len(_answers) >= MOST or not _answers[k].whole:
            del _answers[k]
    answer = Answer(who, items, when_over, ALONE if id_ else 0)
    _answers[(owner, id_ or f"-{id(answer)}")] = answer
    return answer


def at_work(who: str | None = None) -> int:
    """How many answers are being written, for one person or for everyone."""
    return sum(1 for a in _answers.values() if not a.over and who in (None, a.who))


# --- requests with one result: a picture, or a voice note written down ---

_results: dict[tuple[str, str], tuple[asyncio.Task, float]] = {}


async def result(owner: str, id_: str | None, make: Callable[[], Awaitable[T]]) -> T:
    """The same id gets the same result, for a short while. A failure isn't kept, so trying again really tries again."""
    if not id_:
        return await make()
    now = time.monotonic()
    old = sorted((at, k) for k, (task, at) in _results.items() if task.done())
    for at, k in old:
        if now - at > KEEP or len(_results) >= MOST_RESULTS:
            del _results[k]
    key = (owner, id_)
    if key not in _results:
        task = asyncio.create_task(make())
        _results[key] = (task, now)

        def done(t: asyncio.Task) -> None:
            if t.cancelled() or t.exception():
                _results.pop(key, None)
            elif key in _results:
                _results[key] = (t, time.monotonic())
        task.add_done_callback(done)
    return await asyncio.shield(_results[key][0])
