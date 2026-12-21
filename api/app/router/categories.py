"""Step 1 of the Smart Router: understand what kind of request this is.

Version 1 uses fast keyword rules. Phase 2 adds a small model for unclear messages.
"""
import re

CATEGORIES = ("chat", "research", "code", "vision", "image", "document", "voice")

_RULES: list[tuple[str, re.Pattern[str]]] = [
    ("code", re.compile(r"\b(code|python|javascript|typescript|html|css|bug|error|function|traceback|exception)\b", re.I)),
    ("image", re.compile(r"\b(draw|image|picture|logo|paint|illustration|poster)\b", re.I)),
    ("document", re.compile(r"\b(word file|pdf|docx|document|report|resume|cv)\b", re.I)),
    ("research", re.compile(r"\b(why|how|explain|research|what is|latest|today|news|compare)\b", re.I)),
]


def detect_category(text: str, has_image: bool = False, section: str | None = None) -> str:
    if section in ("code", "image"):
        return section
    if has_image:
        return "vision"
    for name, pattern in _RULES:
        if pattern.search(text):
            return name
    return "chat"
