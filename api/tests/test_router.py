import asyncio

from app import registry
from app.providers.openai_compat import ProviderError
from app.router import smart

M = [
    registry.Model("a", "Model A", "openrouter", "a", "standard", ("chat",), ()),
    registry.Model("b", "Model B", "zai", "b", "standard", ("chat",), ("chat",)),
    registry.Model("s", "Safe S", "cloudflare", "s", "safe", ("chat",), ("chat",)),
]


def run(gen):
    async def go():
        return [e async for e in gen]
    return asyncio.run(go())


def setup_function():
    smart._cooldown.clear()
    smart._strikes.clear()
    smart._answered.clear()


def test_safe_mode_never_uses_standard_models():
    assert [m.id for m in registry.candidates("chat", "best", True, M)] == ["s"]


def test_falls_back_when_first_model_fails():
    async def fn(p, model, msgs, safe):
        if model == "a":
            raise ProviderError("down")
        yield "hi"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=M))
    assert ev[-1] == {"type": "done", "model": "Model B"}


def test_mid_answer_failure_continues_with_next_model():
    seen = []
    async def fn(p, model, msgs, safe):
        seen.append(msgs)
        if model == "a":
            yield "Hello "
            raise ProviderError("cut")
        yield "world"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=M))
    text = "".join(e["text"] for e in ev if e["type"] == "delta")
    assert text == "Hello world"
    assert any(e["type"] == "switch" for e in ev)
    assert seen[1][-2] == {"role": "assistant", "content": "Hello "}


def test_error_when_everything_fails():
    async def fn(p, model, msgs, safe):
        raise ProviderError("down")
        yield ""
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", True, stream_fn=fn, models=M))
    assert ev[-1]["type"] == "error"


def test_real_registry_loads_and_has_safe_models():
    assert any(m.privacy == "safe" for m in registry.MODELS)


def test_region_blocked_models_skipped_for_eu_and_unknown():
    g = registry.Model("g", "G", "gemini", "g", "standard", ("chat",), (), registry.EEA_UK_CH)
    assert [m.id for m in registry.candidates("chat", "best", False, [g], "DE")] == []
    assert [m.id for m in registry.candidates("chat", "best", False, [g], None)] == []
    assert [m.id for m in registry.candidates("chat", "best", False, [g], "PK")] == ["g"]


def test_thinking_chunks_keep_model_alive_and_are_hidden():
    async def fn(p, model, msgs, safe):
        yield ""
        yield ""
        yield "answer"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=M))
    assert [e["text"] for e in ev if e["type"] == "delta"] == ["answer"]
    assert ev[-1] == {"type": "done", "model": "Model A"}


def test_silent_model_is_left_for_the_next_one(monkeypatch):
    monkeypatch.setattr(smart, "FIRST_SIGN", 0.05)
    async def fn(p, model, msgs, safe):
        if model == "a":
            await asyncio.sleep(5)  # connected, but says nothing
        yield "hi"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=M))
    assert ev[-1] == {"type": "done", "model": "Model B"}
    assert smart.last_error["a"] == "too slow to start"
    assert not smart._ready(M[0], check_keys=False)  # the next message skips it for a while


def test_best_keeps_answer_quality_and_fast_takes_a_sure_model(monkeypatch):
    models = [*M[:2], registry.Model("c", "Model C", "zai", "c", "standard", ("chat",), ("chat",)),
              registry.Model("s", "Safe S", "cloudflare", "s", "safe", ("chat",), ("chat",), steady=True)]
    tried = []

    async def fn(p, model, msgs, safe):
        tried.append(model)
        if model in ("a", "b"):
            raise ProviderError("busy")
        yield "hi"

    def ask(mode):
        tried.clear(); smart._cooldown.clear(); smart._answered.clear()
        run(smart.route([{"role": "user", "content": "x"}], "chat", mode, False, stream_fn=fn, models=models))
        return list(tried)

    assert ask("best") == ["a", "b", "c"]  # quick refusals: on to the next best answer
    assert ask("fast") == ["b", "c"]  # fast: a refusal costs no time either
    monkeypatch.setattr(smart, "PATIENCE", -1)
    assert ask("best") == ["a", "s"]  # waited too long: no more trying

    async def proven(p, model, msgs, safe):
        tried.append(model)
        if model == "a":
            raise ProviderError("busy")
        yield "hi"
    tried.clear(); smart._cooldown.clear(); smart._answered.clear()
    smart._answered["c"] = smart.time.monotonic()
    run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=proven, models=models))
    assert tried == ["a", "c"]  # c answered recently, so it is trusted before the steady one
    smart._answered.clear()


def test_best_starts_with_the_strongest_models():
    for cat in ("chat", "research", "code", "document"):
        ids = [m.id for m in registry.candidates(cat, "best", False, country="PK")]
        assert ids[:3] == ["gemini-hydrogen", "glm53-or", "gemini-flash"]
        assert registry.candidates(cat, "best", False, country="DE")[0].id == "glm53-or"  # Gemini's free service isn't for the EU
    assert registry.candidates("vision", "best", False, country="PK")[0].id == "gemini-hydrogen"
    assert all(m.privacy == "safe" for m in registry.candidates("chat", "best", True, country="PK"))


def test_silent_thinkers_get_their_own_waiting_time(monkeypatch):
    monkeypatch.setattr(smart, "FIRST_SIGN", 0.05)

    async def fn(p, model, msgs, safe):
        await asyncio.sleep(0.2)
        yield model
    ask = lambda start: run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn,
                                        models=[registry.Model("t", "T", "gemini", "t", "standard", ("chat",), (), start=start)]))
    smart._cooldown.clear()
    assert ask(1)[-1]["type"] == "done"
    smart._cooldown.clear()
    assert ask(0)[-1]["type"] == "error"
    smart._cooldown.clear()
    assert smart._strikes["t"] == 1 and ask(0.3)[-1]["type"] == "error"  # after a failure 0.3 s becomes 0.18 s
    smart._cooldown.clear()
    assert ask(1)[-1]["type"] == "done" and "t" not in smart._strikes


def test_no_retention_is_asked_for_in_normal_mode():
    seen = {}
    async def fn(p, model, msgs, safe):
        seen[model] = safe
        if model == "a":
            raise ProviderError("busy")
        yield "hi"
    models = [registry.Model("a", "Model A", "openrouter", "a", "standard", ("chat",), (), no_retention=True), M[1]]
    run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, models=models))
    assert seen == {"a": True, "b": False}
    real = {m.id: m for m in registry.MODELS}
    assert real["glm53-or"].no_retention and any(m.steady for m in registry.MODELS)


def test_safe_mode_says_who_runs_the_model_and_has_no_fast():
    async def fn(p, model, msgs, safe):
        yield "hi"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", True, stream_fn=fn))
    assert ev[0]["id"] == "gptoss-cf" and ev[0]["host"] == "Cloudflare"
    ev = run(smart.route([{"role": "user", "content": "x"}], "chat", "best", False, stream_fn=fn, country="PK"))
    assert "host" not in ev[0]
    for cat in ("chat", "research", "code", "document", "vision"):
        best, fast = (registry.candidates(cat, mode, True, country="PK") for mode in ("best", "fast"))
        assert best == fast and {m.provider for m in best} <= {"cloudflare", "groq"}
