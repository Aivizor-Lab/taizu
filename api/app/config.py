"""Settings read from environment variables. Real keys live only in the hosting dashboard, never in code."""
import os


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


ALLOWED_ORIGINS = _list("ALLOWED_ORIGINS", "http://localhost:3000")
APP_ENV = os.getenv("APP_ENV", "development")
