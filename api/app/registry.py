"""Loads models.json and picks the ordered list of models for a request."""
import json
from dataclasses import dataclass, field
from pathlib import Path

from app.providers.openai_compat import PROVIDERS


@dataclass(frozen=True)
class Model:
    id: str
    label: str
    provider: str
    model: str
    privacy: str
    best: tuple[str, ...] = field(default_factory=tuple)
    fast: tuple[str, ...] = field(default_factory=tuple)


def load(path: Path = Path(__file__).with_name("models.json")) -> list[Model]:
    raw = json.loads(path.read_text())["models"]
    out = []
    for m in raw:
        if m["provider"] not in PROVIDERS:
            raise ValueError(f"Unknown provider {m['provider']} for {m['id']}")
        if m["privacy"] not in ("safe", "standard"):
            raise ValueError(f"privacy must be safe or standard for {m['id']}")
        out.append(Model(m["id"], m["label"], m["provider"], m["model"], m["privacy"], tuple(m.get("best", [])), tuple(m.get("fast", []))))
    return out


MODELS = load()


def candidates(category: str, mode: str, safe: bool, models: list[Model] | None = None) -> list[Model]:
    """Best or fast models for this category first, then any other model as a backup.

    In Safe mode only models marked 'safe' can ever be chosen, even as a fallback.
    """
    pool = [m for m in (models or MODELS) if not safe or m.privacy == "safe"]
    if category == "vision":
        pool = [m for m in pool if "vision" in m.best or "vision" in m.fast]
    first = [m for m in pool if category in (m.fast if mode == "fast" else m.best)]
    second = [m for m in pool if m not in first and category in (m.best + m.fast)]
    rest = [m for m in pool if m not in first and m not in second and category != "vision"]
    return first + second + rest
