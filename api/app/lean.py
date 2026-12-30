"""Small savings that add up: spend big models and long histories only where they help."""
import re

_SMALL = re.compile(
    r"^(?:(?:hi+|hello+|hey+|salam|salaam|assalam[ -]?o[ -]?alaikum|aoa|good (?:morning|evening|night|afternoon)|"
    r"thanks?(?: you)?|thank you(?: so much)?|thx|shukriya|ok(?:ay)?|done|great|nice|cool|bye|good ?bye|"
    r"how are you|kaise ho|kese ho|kya haal hai|taizu|zu|there|bro|bhai|dear|very much)[\s,.!?]*)+$", re.I)

HISTORY_CHARS = 32_000  # about 8,000 tokens of earlier conversation
HISTORY_CHARS_FAST = 10_000  # Fast reads less of it, and the quickest models only take short requests
FILE_MARK = "\n\n[File: "


def is_small_talk(text: str) -> bool:
    return len(text) <= 60 and bool(_SMALL.match(text.strip()))


def _size(m: dict) -> int:
    c = m["content"]
    return len(c) if isinstance(c, str) else sum(len(p.get("text") or "") for p in c)


def trim_history(history: list[dict], chars: int = HISTORY_CHARS) -> list[dict]:
    """Keeps the newest message whole, then as much recent conversation as fits.

    The latest attached document always stays, so follow-up questions about it keep working.
    """
    if not history:
        return history
    keep = [history[-1]]
    left = chars
    full = file_seen = False
    file_seen = _has_file(history[-1])
    for m in reversed(history[:-1]):
        if _has_file(m) and not file_seen:
            file_seen = True
            keep.append(m)
            continue
        if full or _size(m) > left:
            full = True  # don't skip over a message: older ones would lose their context
            continue
        left -= _size(m)
        keep.append(m)
    keep.reverse()
    return keep


def _has_file(m: dict) -> bool:
    c = m["content"]
    texts = [c] if isinstance(c, str) else [p.get("text") or "" for p in c]
    return m["role"] == "user" and any(FILE_MARK in t for t in texts)
