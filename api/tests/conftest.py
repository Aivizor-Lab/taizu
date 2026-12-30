"""Every test starts with an empty server memory."""
import base64
import json
import time

import pytest

from app import auth, guard, guests, limits, once, planner, search, speak, voice
from app.providers import openai_compat
from app.router import smart


@pytest.fixture(autouse=True)
def empty_memory():
    for d in (guests._seen, guests._total, limits._counts, limits._returned, limits._starts, limits._known, search._cache, planner._resting, voice._resting, speak._resting, speak._voices, speak._letters,
              smart._cooldown, smart._strikes, smart._answered, smart._speed, smart.last_error, auth._cache, auth._refused, guard._windows, once._answers, once._results,
              openai_compat._plain_only):
        d.clear()
    limits._no_table_until, limits._kept_in = 0.0, "memory"
    voice._plain["gemini"] = False


def sign_in_token(who: str = "u1", runs_out: float = 3600) -> str:
    """Looks like a Supabase token. Only Supabase can tell that it isn't one."""
    claims = base64.urlsafe_b64encode(json.dumps({"sub": who, "exp": time.time() + runs_out}).encode()).decode().rstrip("=")
    return f"e30.{claims}.c2ln"
