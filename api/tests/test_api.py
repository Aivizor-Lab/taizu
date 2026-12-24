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
    # One first message is open to visitors (see test_lean.py); a conversation is not, and a bad token never passes as a guest.
    m = {"role": "user", "content": "hi"}
    assert TestClient(app).post("/chat", json={"messages": [m, m]}).status_code == 401
    assert TestClient(app).post("/chat", json={"messages": [m]}, headers={"Authorization": "Bearer nope"}).status_code in (401, 503)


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


def test_image_endpoint_and_daily_limit():
    import os
    os.environ["TAIZU_FAKE_PROVIDERS"] = "1"
    os.environ["IMAGE_DAILY_LIMIT"] = "2"
    from importlib import reload
    from app import config, limits, main
    reload(config); reload(limits); reload(main)
    from fastapi.testclient import TestClient
    c = TestClient(main.app)
    h = {"Authorization": "Bearer test"}
    for _ in range(2):
        r = c.post("/image", json={"prompt": "a red fox"}, headers=h)
        assert r.status_code == 200 and r.json()["image"].startswith("data:image/")
    assert c.post("/image", json={"prompt": "again"}, headers=h).status_code == 429
    for k in ("TAIZU_FAKE_PROVIDERS", "IMAGE_DAILY_LIMIT"):
        os.environ.pop(k)
    reload(config); reload(limits); reload(main)


def test_pick_image_handles_rest_envelope():
    import httpx
    from app.images import _pick_image
    r = httpx.Response(200, json={"result": {"image": "AAAA"}, "success": True})
    assert _pick_image(r) == "data:image/jpeg;base64,AAAA"


def test_memory_guide_lists_items_and_rules():
    from app.main import memory_guide
    g = memory_guide(["Likes short answers"])
    assert "- Likes short answers" in g and "<memory>" in g


def test_search_words_leave_out_attached_files():
    from app.main import search_words
    assert search_words('latest price?\n\n[File: secret.pdf]\n"""\nprivate text\n"""') == "latest price?"
    assert search_words("news today") == "news today"
