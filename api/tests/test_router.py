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
