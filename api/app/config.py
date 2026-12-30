"""Settings read from environment variables. Real keys live only in the hosting dashboard, never in code."""
import os


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


ALLOWED_ORIGINS = _list("ALLOWED_ORIGINS", "http://localhost:3000")
APP_ENV = os.getenv("APP_ENV", "development")

def _supabase_url(raw: str) -> str:
    """Accepts the URL with or without https:// and with extra paths or spaces pasted by mistake."""
    u = raw.strip().strip('"').strip("'").rstrip("/")
    if u and not u.startswith(("http://", "https://")):
        u = "https://" + u
    for tail in ("/rest/v1", "/auth/v1"):
        if u.endswith(tail):
            u = u[: -len(tail)]
    return u


SUPABASE_URL = _supabase_url(os.getenv("SUPABASE_URL", ""))
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip().strip('"').strip("'")

# Soft limits per user per day (they only protect the free quota; raise them any time).
DAILY_LIMIT = int(os.getenv("DAILY_LIMIT", "150"))
SAFE_DAILY_LIMIT = int(os.getenv("SAFE_DAILY_LIMIT", "40"))
WEB_DAILY_LIMIT = int(os.getenv("WEB_DAILY_LIMIT", "15"))
IMAGE_DAILY_LIMIT = int(os.getenv("IMAGE_DAILY_LIMIT", "8"))
VOICE_DAILY_LIMIT = int(os.getenv("VOICE_DAILY_LIMIT", "40"))  # voice notes; a very long one counts as several
# Visitors who haven't signed in: messages a day per internet address, and for everyone together.
GUEST_PER_ADDRESS = int(os.getenv("GUEST_PER_ADDRESS", "5"))
GUEST_DAILY_TOTAL = int(os.getenv("GUEST_DAILY_TOTAL", "300"))
GUEST_WEB_TOTAL = int(os.getenv("GUEST_WEB_TOTAL", "15"))  # web searches TAIZU may do for all visitors together
GUEST_VOICE_PER_ADDRESS = int(os.getenv("GUEST_VOICE_PER_ADDRESS", "5"))
GUEST_VOICE_TOTAL = int(os.getenv("GUEST_VOICE_TOTAL", "60"))
# Reading answers aloud, counted in letters (an answer has about 900). Microsoft gives 500,000 a month for free.
SPEAK_DAILY_LETTERS = int(os.getenv("SPEAK_DAILY_LETTERS", "10000"))
GUEST_SPEAK_LETTERS = int(os.getenv("GUEST_SPEAK_LETTERS", "2500"))
GUEST_SPEAK_TOTAL = int(os.getenv("GUEST_SPEAK_TOTAL", "10000"))

# For local tests only: answer with a fake model instead of calling providers.
FAKE_PROVIDERS = os.getenv("TAIZU_FAKE_PROVIDERS") == "1"
