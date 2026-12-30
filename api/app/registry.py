"""Loads models.json and picks the ordered list of models for a request."""
import json
from dataclasses import dataclass, field
from pathlib import Path

from app.providers.openai_compat import EFFORT, PROVIDERS

# European Economic Area, United Kingdom and Switzerland.
EEA_UK_CH = frozenset(
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH".split()
)
REGION_SETS = {"EEA_UK_CH": EEA_UK_CH}


@dataclass(frozen=True)
class Model:
    id: str
    label: str
    provider: str
    model: str
    privacy: str
    best: tuple[str, ...] = field(default_factory=tuple)
    fast: tuple[str, ...] = field(default_factory=tuple)
    blocked: frozenset[str] = frozenset()
    first_token: int = 20
    start: int = 0  # seconds to wait for the first word of a text answer, for models that think silently (0: the usual)
    steady: bool = False  # rarely busy: a good second choice when another model fails
    no_retention: bool = False  # OpenRouter only: always ask for hosts that keep nothing and never train
    quick: dict = field(default_factory=dict, hash=False)  # added to the request in Fast mode, mostly to skip thinking
    usual: float = 6.0  # seconds a short answer takes, until TAIZU has measured it
    most_tokens: int = 0  # question and answer together, on free plans with a small limit per minute (0: no limit)
    wide: bool = False  # knows many small languages, so it comes first for Saraiki, Pashto or Swahili


def load(path: Path = Path(__file__).with_name("models.json")) -> list[Model]:
    raw = json.loads(path.read_text())["models"]
    out = []
    for m in raw:
        if m["provider"] not in PROVIDERS:
            raise ValueError(f"Unknown provider {m['provider']} for {m['id']}")
        if m["privacy"] not in ("safe", "standard"):
            raise ValueError(f"privacy must be safe or standard for {m['id']}")
        blocked = REGION_SETS[m["blocked_regions"]] if m.get("blocked_regions") else frozenset()
        if m.get("effort"):
            EFFORT[m["model"]] = m["effort"]
        out.append(Model(m["id"], m["label"], m["provider"], m["model"], m["privacy"],
                         tuple(m.get("best", [])), tuple(m.get("fast", [])), blocked,
                         int(m.get("first_token_seconds", 20)), int(m.get("start_seconds", 0)),
                         bool(m.get("steady")), bool(m.get("no_retention")),
                         m.get("quick") or {}, float(m.get("usual_seconds", 6)), int(m.get("most_tokens", 0)), bool(m.get("wide"))))
    return out


MODELS = load()


def candidates(category: str, mode: str, safe: bool, models: list[Model] | None = None,
               country: str | None = None, wide: bool = False) -> list[Model]:
    """Best or fast models for this category first, then any other model as a backup.

    In Safe mode only models marked 'safe' can ever be chosen, even as a fallback.
    A model with blocked regions is skipped when the user's country is there or unknown.
    wide: the answer is in a small language, so models that know many languages come before all others.
    """
    pool = [m for m in (models or MODELS) if not safe or m.privacy == "safe"]
    pool = [m for m in pool if not m.blocked or (country and country not in m.blocked)]
    if category == "vision":
        pool = [m for m in pool if "vision" in m.best or "vision" in m.fast]
    first = [m for m in pool if category in (m.fast if mode == "fast" else m.best)]
    second = [m for m in pool if m not in first and category in (m.best + m.fast)]
    rest = [m for m in pool if m not in first and m not in second and category != "vision"]
    return sorted(first + second + rest, key=lambda m: wide and not m.wide)
