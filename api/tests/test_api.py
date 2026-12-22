from fastapi.testclient import TestClient

from app.main import app
from app.router.categories import detect_category

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_categories():
    assert detect_category("fix this python error") == "code"
    assert detect_category("draw a logo for my shop") == "image"
    assert detect_category("explain photosynthesis") == "research"
    assert detect_category("hello there") == "chat"
    assert detect_category("what is this?", has_image=True) == "vision"
    assert detect_category("anything", section="image") == "image"


def test_chat_needs_sign_in():
    from fastapi.testclient import TestClient
    from app.main import app
    r = TestClient(app).post("/chat", json={"messages": [{"role": "user", "content": "hi"}]})
    assert r.status_code in (401, 503)


def test_supabase_url_is_cleaned():
    from app.config import _supabase_url
    assert _supabase_url(" abc.supabase.co/ ") == "https://abc.supabase.co"
    assert _supabase_url("https://abc.supabase.co/rest/v1") == "https://abc.supabase.co"
