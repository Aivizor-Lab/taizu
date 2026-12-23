from fastapi.testclient import TestClient

from app import config, keys
from app.main import app


def test_keys_differ_by_user_and_are_stable(monkeypatch):
    monkeypatch.setenv("ENCRYPTION_KEY", "x" * 44)
    a, b = keys.user_key("a"), keys.user_key("b")
    assert a["key"] != b["key"] and a == keys.user_key("a") and a["kid"] == b["kid"]
    monkeypatch.setenv("ENCRYPTION_KEY", "y" * 44)
    assert keys.user_key("a")["key"] != a["key"] and keys.user_key("a")["kid"] != a["kid"]


def test_key_needs_sign_in_and_status_never_shows_it(monkeypatch):
    monkeypatch.setenv("ENCRYPTION_KEY", "secret-master-value-that-is-long-enough")
    monkeypatch.setattr(config, "FAKE_PROVIDERS", True)
    c = TestClient(app)
    assert c.get("/key").status_code == 401
    assert c.get("/key", headers={"Authorization": "Bearer test"}).json() == keys.user_key("test-user")
    s = c.get("/status")
    assert s.json()["encryption"] == "on" and "secret-master" not in s.text and keys.user_key("test-user")["key"] not in s.text


def test_off_and_too_short(monkeypatch):
    monkeypatch.setattr(config, "FAKE_PROVIDERS", True)
    h = {"Authorization": "Bearer test"}
    monkeypatch.delenv("ENCRYPTION_KEY", raising=False)
    assert TestClient(app).get("/key", headers=h).json()["key"] is None
    monkeypatch.setenv("ENCRYPTION_KEY", "short")
    assert TestClient(app).get("/key", headers=h).status_code == 503
