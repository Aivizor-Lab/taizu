"""Settings read from environment variables. Real keys live only in the hosting dashboard, never in code."""
import os


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


ALLOWED_ORIGINS = _list("ALLOWED_ORIGINS", "http://localhost:3000")
APP_ENV = os.getenv("APP_ENV", "development")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")

# Soft limits per user per day (they only protect the free quota; raise them any time).
DAILY_LIMIT = int(os.getenv("DAILY_LIMIT", "150"))
SAFE_DAILY_LIMIT = int(os.getenv("SAFE_DAILY_LIMIT", "40"))

# For local tests only: answer with a fake model instead of calling providers.
FAKE_PROVIDERS = os.getenv("TAIZU_FAKE_PROVIDERS") == "1"
