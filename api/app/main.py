"""TAIZU backend. Every AI request will pass through here, so API keys never reach the browser."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import config
from app.router.categories import detect_category

app = FastAPI(title="TAIZU API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "taizu-api", "env": config.APP_ENV}


@app.get("/route-preview")
def route_preview(text: str) -> dict:
    """Shows which category the Smart Router would pick for a message (Phase 0 preview)."""
    return {"category": detect_category(text)}
