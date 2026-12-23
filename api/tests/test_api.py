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


def test_image_message_goes_to_vision_models():
    import os
    os.environ["TAIZU_FAKE_PROVIDERS"] = "1"
    from importlib import reload
    from app import config, main
    reload(config); reload(main)
    from fastapi.testclient import TestClient
    img = "data:image/png;base64,iVBORw0KGgo="
    body = {"messages": [{"role": "user", "content": [{"type": "text", "text": "what is this"}, {"type": "image_url", "image_url": {"url": img}}]}]}
    r = TestClient(main.app).post("/chat", json=body, headers={"Authorization": "Bearer test"})
    assert r.status_code == 200
    assert '"category": "vision"' in r.text
    import json as _j
    text = "".join(_j.loads(l[5:])["text"] for l in r.text.split("\n\n") if '"delta"' in l)
    assert text.startswith("I can see 1 image")
    os.environ.pop("TAIZU_FAKE_PROVIDERS")
    reload(config); reload(main)


def test_safe_mode_vision_uses_only_safe_models():
    from app.registry import candidates
    assert all(m.privacy == "safe" for m in candidates("vision", "best", True))
    assert candidates("vision", "best", True)


def test_web_search_sends_sources_then_answer():
    import os, json as _j
    os.environ["TAIZU_FAKE_PROVIDERS"] = "1"
    from importlib import reload
    from app import config, main
    reload(config); reload(main)
    from fastapi.testclient import TestClient
    c = TestClient(main.app)
    r = c.post("/chat", json={"messages": [{"role": "user", "content": "news today"}], "web": True}, headers={"Authorization": "Bearer test"})
    ev = [_j.loads(l[5:]) for l in r.text.split("\n\n") if l.startswith("data:")]
    types = [e["type"] for e in ev]
    assert types.index("sources") < types.index("delta")
    assert len(next(e for e in ev if e["type"] == "sources")["sources"]) == 2
    assert "[1]" in "".join(e.get("text", "") for e in ev)
    r2 = c.post("/chat", json={"messages": [{"role": "user", "content": "x"}], "web": True, "safe": True}, headers={"Authorization": "Bearer test"})
    assert r2.status_code == 400
    os.environ.pop("TAIZU_FAKE_PROVIDERS"); reload(config); reload(main)
