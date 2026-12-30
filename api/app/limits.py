"""Per-user soft daily limits, so one person can't use up everyone's free quota."""
import datetime as dt

from app import config

_counts: dict[tuple, int] = {}
GUESTS = "guests"  # visitors share one small count of web searches


def give_back(user_id: str, safe: bool, kind: str = "chat") -> None:
    """Nothing was made, so it doesn't count against the day."""
    key = (user_id, dt.date.today().isoformat(), safe, kind)
    if _counts.get(key, 0) > 0:
        _counts[key] -= 1


def take(user_id: str, safe: bool, kind: str = "chat") -> bool:
    day = dt.date.today().isoformat()
    key = (user_id, day, safe, kind)
    web = config.GUEST_WEB_TOTAL if user_id == GUESTS else config.WEB_DAILY_LIMIT
    limit = config.IMAGE_DAILY_LIMIT if kind == "image" else web if kind == "web" else config.SAFE_DAILY_LIMIT if safe else config.DAILY_LIMIT
    if _counts.get(key, 0) >= limit:
        return False
    _counts[key] = _counts.get(key, 0) + 1
    if len(_counts) > 50000:  # forget old days
        for k in [k for k in _counts if k[1] != day]:
            del _counts[k]
    return True
