import asyncio

import pytest
from fastapi.testclient import TestClient

from app import config, guests, lean, limits, registry, search
from app.main import app
from app.router import smart


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(config, "FAKE_PROVIDERS", True)
    guests._seen.clear(); limits._counts.clear(); search._cache.clear()
    smart._cooldown.clear(); smart._strikes.clear()
    monkeypatch.setattr(guests, "_total", 0)


def ask(text="tell me about rivers", headers=None, **kw):
    return TestClient(app).post("/chat", json={"messages": [{"role": "user", "content": text}], **kw}, headers=headers or {})


ME = {"Authorization": "Bearer test"}


def test_small_talk():
    for t in ["hi", "Hello!", "thanks bro", "Assalam o alaikum", "ok thank you"]:
        assert lean.is_small_talk(t), t
    for t in ["hi, fix my python bug", "how are you going to solve x^2=4", "ok now write an essay", "", "history of Zu dynasty"]:
        assert not lean.is_small_talk(t), t


def test_trim_keeps_newest_and_latest_file():
    msg = lambda i, t: {"role": "user" if i % 2 == 0 else "assistant", "content": t}
    h = [msg(0, "read this\n\n[File: a.pdf]\n" + "d" * 50_000)] + [msg(i, "x" * 5_000) for i in range(1, 21)]
    out = lean.trim_history(h)
    assert out[0] is h[0] and out[-1] is h[-1]
    assert sum(len(m["content"]) for m in out[1:]) <= lean.HISTORY_CHARS + 5_000
    assert out[1:] == h[-(len(out) - 1):]
    assert lean.trim_history(h[:3]) == h[:3]


def test_guest_gets_plain_message_only():
    assert ask().status_code == 200
    two = {"messages": [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}, {"role": "user", "content": "c"}]}
    assert TestClient(app).post("/chat", json=two).status_code == 401
    assert ask("x" * 4001).status_code == 401
    assert '"sources"' not in ask("news", web=True).text
    assert TestClient(app).post("/image", json={"prompt": "fox"}).status_code == 401


def test_guest_limits_per_address_and_total(monkeypatch):
    a, b = {"cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9"}, {"cf-connecting-ip": "2.2.2.2"}
    for i in range(config.GUEST_PER_ADDRESS):
        assert ask(headers={**a, "x-forwarded-for": f"8.8.8.{i}"}).status_code == 200
    assert ask(headers=a).status_code == 401 and ask(headers=b).status_code == 200
    assert "1.1.1.1" not in str(guests._seen)
    monkeypatch.setattr(config, "GUEST_DAILY_TOTAL", 0)
    assert ask(headers={"cf-connecting-ip": "3.3.3.3"}).status_code == 401
    assert ask(headers=ME).status_code == 200


def test_answer_still_comes_when_searches_run_out(monkeypatch):
    monkeypatch.setattr(config, "WEB_DAILY_LIMIT", 0)
    r = ask("latest news", headers=ME, web=True, web_auto=True)
    assert r.status_code == 200 and '"notice"' in r.text and '"done"' in r.text and '"sources"' not in r.text


def test_repeated_search_is_free(monkeypatch):
    monkeypatch.setattr(config, "WEB_DAILY_LIMIT", 0)
    search._remember("Latest  News", [{"title": "T", "url": "https://a.com", "content": "c"}])
    assert "https://a.com" in ask("latest news", headers=ME, web=True).text


def test_failing_model_rests_longer_each_time():
    m = registry.MODELS[0]
    waits = []
    for _ in range(4):
        smart._rest(m, 300, "slow")
        waits.append(round(smart._cooldown[m.id] - smart.time.monotonic()))
    assert waits == [300, 600, 1200, 2400]


def test_endless_thinking_moves_to_next_model(monkeypatch):
    monkeypatch.setattr(smart, "FIRST_WORD", 0.05)
    models = [registry.Model(i, i, "zai", i, "standard", ("chat",), ()) for i in ("thinker", "talker")]

    async def fn(p, model, msgs, safe):
        if model == "thinker":
            while True:
                await asyncio.sleep(0.01)
                yield ""
        yield "hi"

    async def go():
        return [e async for e in smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=models)]
    assert asyncio.run(go())[-1] == {"type": "done", "model": "talker"}


def test_error_reason_never_repeats_provider_text():
    from app.providers.openai_compat import _reason
    assert "privacy setting" in _reason(404, '{"error":{"message":"No endpoints found matching your data policy"}}')
    assert "daily" in _reason(429, "Rate limit exceeded: free-models-per-day")
    assert "balance" in _reason(429, '{"error":{"code":"1113","message":"Insufficient balance or no resource package. Please recharge."}}')
    assert "busy" in _reason(429, "model:free is temporarily rate-limited upstream. my secret message")
    assert "at once" in _reason(429, "Rate limit reached for requests")
    assert _reason(429, "my secret message") == "HTTP 429"
    assert _reason(400, "bad input: my secret message") == "HTTP 400"
