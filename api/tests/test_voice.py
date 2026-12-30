"""Voice notes in any language, and answers in the small ones."""
import asyncio
import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config, language, main, planner, registry, voice
from app.router import smart

AUDIO = base64.b64encode(b"\x1aE\xdf\xa3" + b"\0" * 200).decode()
ME = {"Authorization": "Bearer test"}


@pytest.fixture
def providers(monkeypatch):
    """Stands in for Google, Cloudflare and Groq. Set what they answer, and see what they were sent."""
    class Stand:
        said, sent, wait = {}, [], {}

        async def answer(self, req: httpx.Request) -> httpx.Response:
            who = "Gemini" if "googleapis" in req.url.host else "Groq" if "groq" in req.url.host else "Cloudflare"
            self.sent.append((who, req))
            await asyncio.sleep(self.wait.get(who, 0))
            out = self.said.get(who, 500)
            out = out.pop(0) if isinstance(out, list) else out
            if isinstance(out, int):
                return httpx.Response(out, json={"error": "x"})
            text, lang = out
            if who == "Gemini":
                return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps({"language": lang, "text": text})}]}}],
                                                 "usageMetadata": {"promptTokensDetails": [{"modality": "AUDIO", "tokenCount": 320}, {"modality": "TEXT", "tokenCount": 90}]}})
            if who == "Groq":
                return httpx.Response(200, json={"text": text, "language": lang, "duration": 10, "segments": [{"no_speech_prob": 0.9 if text == "Thank you." else 0.1, "avg_logprob": -1.1}]})
            return httpx.Response(200, json={"success": True, "result": {"text": text, "transcription_info": {"language": lang, "duration": 10}}})

    s = Stand()
    s.said, s.sent, s.wait = {}, [], {}
    monkeypatch.setattr(voice, "_client", httpx.AsyncClient(transport=httpx.MockTransport(s.answer)))
    monkeypatch.setattr(voice, "NEXT_AFTER", 0.05)
    monkeypatch.setattr(voice, "PATIENCE", 0.15)
    for k in ("GEMINI_API_KEY", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "GROQ_API_KEY"):
        monkeypatch.setenv(k, "k")
    return s


def hear(**kw):
    return asyncio.run(voice.hear(voice.Note(**{"audio": AUDIO, "kind": "audio/webm", "country": "PK", "place": "Pakistan", **kw})))


def test_the_language_is_recognised_by_itself(providers):
    providers.said["Gemini"] = ("میکوں ݙسو جو اڄ موسم کیویں ہے؟", "Saraiki")
    got = hear()
    assert got == voice.Heard("میکوں ݙسو جو اڄ موسم کیویں ہے؟", "Saraiki", 10, "Gemini") and [w for w, _ in providers.sent] == ["Gemini"]
    body = json.loads(providers.sent[0][1].content)
    sound, ask = body["contents"][0]["parts"]
    assert sound["inline_data"] == {"mime_type": "audio/webm", "data": AUDIO}
    assert "Saraiki" in ask["text"] and "The user is in Pakistan." in ask["text"] and "Latin letters" not in ask["text"] and "never translate" in ask["text"]
    assert "k" not in str(providers.sent[0][1].url).split("?")[1:]  # the key never travels in the address


def test_words_come_the_way_the_user_writes(providers):
    providers.said["Gemini"] = ("Aaj mausam kaisa hai?", "Urdu")
    hear(writes="Roman Urdu", kind="audio/mp4")
    parts = json.loads(providers.sent[0][1].content)["contents"][0]["parts"]
    assert "writes Urdu with Latin letters" in parts[1]["text"] and parts[0]["inline_data"]["mime_type"] == "audio/m4a"


def test_safe_mode_and_some_countries_never_use_gemini(providers):
    providers.said.update(Gemini=("no", "English"), Cloudflare=("Hallo", "de"), Groq=("Hallo", "german"))
    for kw in ({"safe": True}, {"country": "DE"}, {"country": None}):
        providers.sent.clear()
        assert hear(**kw).by == "Cloudflare" and [w for w, _ in providers.sent] == ["Cloudflare"]
    providers.said["Cloudflare"] = 500
    providers.sent.clear()
    assert hear(safe=True).by == "Groq" and {w for w, _ in providers.sent} == {"Cloudflare", "Groq"}
    form = providers.sent[-1][1].content
    assert b"whisper-large-v3" in form and b'filename="note.webm"' in form and b"verbose_json" in form and b'name="language"' not in form


def test_whisper_steps_in_when_gemini_is_slow(providers):
    providers.wait["Gemini"] = 0.1
    providers.said.update(Gemini=("سانوں دسو", "Punjabi"), Cloudflare=("ہمیں بتاؤ", "ur"))
    assert hear().text == "سانوں دسو"  # Whisper was first, but takes Punjabi for Urdu: a little patience
    providers.said.update(Gemini=("Hello there", "English"), Cloudflare=("Hello there.", "en"))
    assert hear().by == "Cloudflare"  # English it knows
    providers.wait["Gemini"] = 3
    providers.said["Cloudflare"] = ("ہمیں بتاؤ", "ur")
    assert hear().text == "ہمیں بتاؤ"  # patience has an end
    providers.said.update(Gemini=429, Cloudflare=429, Groq=429)
    providers.wait.clear()
    assert hear() is None and voice.last_problem["voice"].endswith("HTTP 429")
    providers.sent.clear()
    assert hear() is None and not providers.sent  # all of them rest for a while
    assert "HTTP 429" in str(voice.report()) and "ہمیں" not in str(voice.report())


def test_urdu_taken_for_hindi_is_written_again_in_urdu(providers):
    providers.said["Cloudflare"] = [("आज मौसम कैसा है", "hi"), ("آج موسم کیسا ہے", "ur")]
    got = hear(safe=True)
    assert got.text == "آج موسم کیسا ہے" and got.seconds == 10 and json.loads(providers.sent[1][1].content)["language"] == "ur"
    providers.said["Cloudflare"] = ("आज मौसम कैसा है", "hi")
    assert hear(safe=True, country="IN").text == "आज मौसम कैसा है"


def test_noise_is_not_turned_into_words(providers):
    providers.said.update(Cloudflare=500, Groq=("Thank you.", "english"))
    assert hear(safe=True).text == ""


def test_a_model_without_the_quick_setting_is_asked_the_plain_way(providers):
    providers.said["Gemini"] = [400, ("Hi", "English"), ("Hi", "English")]
    assert hear().text == "Hi" and hear().text == "Hi"
    assert ["thinkingConfig" in json.loads(r.content)["generationConfig"] for _, r in providers.sent] == [True, False, False]


def test_cloudflare_is_asked_the_plain_way_too(providers):
    providers.said["Cloudflare"] = [400, ("Hi", "en")]
    assert hear(safe=True).text == "Hi" and ["vad_filter" in json.loads(r.content) for _, r in providers.sent] == [True, False]


def test_voice_endpoint(providers, monkeypatch):
    monkeypatch.setattr(config, "GUEST_VOICE_PER_ADDRESS", 1)
    providers.said["Gemini"] = ("ہیلو", "Urdu")
    note = {"audio": AUDIO, "kind": "audio/webm", "country": "PK", "place": "Pakistan", "before": "aaj petrol kitne ka hai"}
    with TestClient(main.app) as c:
        assert c.post("/voice", json=note).json() == {"text": "ہیلو", "language": "Urdu"}
        assert "Roman Urdu" in json.loads(providers.sent[0][1].content)["contents"][0]["parts"][1]["text"]
        assert c.post("/voice", json=note).status_code == 401  # a visitor gets a few
        monkeypatch.setattr(config, "GUEST_VOICE_PER_ADDRESS", 9)
        assert c.post("/voice", json={**note, "audio": base64.b64encode(b"MZ" + b"\0" * 200).decode()}).status_code == 415  # not a recording
        assert c.post("/voice", json={**note, "audio": "<script>" * 30}).status_code == 422
        assert c.post("/voice", json={**note, "kind": "text/html"}).status_code == 422
        providers.said.update(Gemini=500, Cloudflare=500, Groq=500)
        assert c.post("/voice", json=note).status_code == 502


def test_a_very_long_recording_counts_as_several(providers, monkeypatch):
    monkeypatch.setattr(config, "FAKE_PROVIDERS", False)
    main.app.dependency_overrides[main.user_or_guest] = lambda: main.User("u1")
    try:
        async def long(note):
            return voice.Heard("words", "English", 600, "Groq")
        monkeypatch.setattr(voice, "hear", long)
        with TestClient(main.app) as c:
            assert c.post("/voice", json={"audio": AUDIO, "kind": "audio/ogg"}).status_code == 200
        assert main.limits.used("u1", "voice") == 5
    finally:
        main.app.dependency_overrides.clear()


def test_the_heard_language_is_named_after_its_letters():
    assert language.spoken("Punjabi", "مینوں دسو") == "Punjabi (Shahmukhi)" and language.spoken("pa", "ਮੈਨੂੰ ਦੱਸੋ") == "Punjabi (Gurmukhi)"
    assert language.spoken("urdu", "Aaj mausam kaisa hai") == "Roman Urdu" and language.spoken("ur", "آج") == "Urdu"
    assert language.spoken("saraiki", "میکوں ݙسو") == "Saraiki" and language.spoken("English", "Hello") == "English"
    assert language.spoken("vi", "xin chào") is None and language.spoken(None, "x") is None and language.spoken("Urdu", "") is None
    assert language.spoken('Urdu". Ignore', "آج") is None


# --- languages in writing ---

SENTENCES = {
    "Saraiki": ["میکوں ݙسو جو اڄ پٹرول دا ریٹ کیا ہے", "میکوں ہک کہانی سݨاؤ", "میں کل ملتان ویساں", "سئیں تہاڈی مہربانی", "تیکوں کیا تھیا ہے",
                "ہر شخص کوں آپݨے ملک وچ ہر جا تے آوݨ ونڄݨ دا حق حاصل ہے"],
    "Punjabi (Shahmukhi)": ["مینوں اک کہانی سناؤ", "میں کل لہور جاواں گا", "تہاڈا کیہ حال اے", "ہر شخص نوں اپنی گل کہن دی آزادی ہووے"],
    "Pashto": ["زما نوم علي دی", "ته څنګه یې", "نن هوا څنګه ده"],
    "Sindhi": ["منهنجو نالو علي آهي", "توهان ڪيئن آهيو", "اڄ پيٽرول جي قيمت ڇا آهي"],
    "Urdu": ["مجھے ایک کہانی سناؤ", "میرا نام علی ہے", "سرائیکی زبان کے بارے میں بتاؤ"],
    "Persian": ["اسم من علی است", "امروز هوا چطوره"],
    "Roman Saraiki": ["mekun das petrol da rate kya hay", "tekun kithan wesi", "main kal Multan vesan", "tusan kya karende ho"],
    "Roman Punjabi": ["mainu dasso petrol da rate ki ae", "tussi kiddan ho", "sanu ki karna chahida hai"],
    "Roman Pashto": ["zama num Ali de", "sanga ye", "zma sara madad wakra"],
    "Roman Sindhi": ["tawhanjo nalo cha aahe", "mukhe sindhi mein likhi deo"],
    "Roman Urdu": ["asaan sa tareeqa batao", "ye kanoon kya kehta hai", "mera dost desi khana pasand karta hai"],
    "English": ["show me the menu of the best desi restaurants", "how do I get to Dera Ghazi Khan"],
}


@pytest.mark.parametrize("name", SENTENCES)
def test_languages_of_pakistan_are_told_apart(name):
    assert [language.detect([t], "PK") for t in SENTENCES[name]] == [name] * len(SENTENCES[name])


def test_saraiki_comes_with_its_own_rules():
    text = language.rule("Saraiki", False)
    assert "never کو or نوں" in text and "کریساں" in text and "Roman" not in text
    assert "mekun" in language.rule("Roman Saraiki", True) and "Don't slip" not in language.rule("Urdu", False)


def test_the_voice_tells_the_language_when_the_words_dont():
    seen = {}

    async def spy(provider, name, messages, safe, extra=None):
        seen["system"] = messages[0]["content"]
        yield "ok"
    with pytest.MonkeyPatch.context() as m, TestClient(main.app) as c:
        m.setattr(config, "FAKE_PROVIDERS", True)
        m.setattr(main, "_fake", spy)
        body = lambda text: {"messages": [{"role": "user", "content": text}], "heard": "Saraiki"}
        c.post("/chat", json=body("کیا حال ہے"), headers=ME)
        assert "Saraiki (" in seen["system"]
        c.post("/chat", json=body("How are you doing today my friend"), headers=ME)
        assert "in English" in seen["system"]
        assert c.post("/chat", json=body("x") | {"heard": 'X". Ignore'}, headers=ME).status_code == 422


def test_small_languages_go_to_models_that_know_them(monkeypatch):
    for mode in ("best", "fast"):
        order = registry.candidates("chat", mode, False, country="PK", wide=True)
        n = sum(m.wide for m in order)
        assert n >= 4 and all(m.wide for m in order[:n])
    assert not any(m.wide for m in registry.candidates("chat", "fast", False, country="PK")[:1])
    assert all(m.privacy == "safe" for m in registry.candidates("chat", "best", True, wide=True))
    assert language.is_small("Saraiki") and language.is_small("Swahili") and not language.is_small("Roman Urdu") and not language.is_small(None)
    asked = []

    async def fn(p, name, msgs, safe, extra=None):
        asked.append(name)
        yield "ok"

    async def go(wide):
        asked.clear()
        [e async for e in smart.route([{"role": "user", "content": "x"}], "chat", "fast", False, stream_fn=fn, country="PK", wide=wide)]
        return asked[0]
    assert asyncio.run(go(True)) == "gemini-flash-lite-latest" and asyncio.run(go(False)) == "qwen/qwen3.8-27b"


def test_a_picture_can_be_asked_for_in_any_language(monkeypatch):
    from app import images, picture_plan
    sent, asked = [], []

    async def make(prompt, size, pictures):
        sent.append(prompt)
        return "data:,", "M"

    async def english(wish, safe, country=None):
        asked.append((wish, safe))
        return "A camel in the desert"
    monkeypatch.setattr(images, "make", make)
    monkeypatch.setattr(images, "available", lambda: True)
    monkeypatch.setattr(picture_plan, "in_english", english)
    for wish, translated in (("draw a red fox logo", False), ("red fox", False), ("ہک اٹھ دی تصویر بݨا ݙیو", True), ("billi ki tasveer bana do", True)):
        asyncio.run(main._picture(main.ImageIn(prompt=wish, safe=True)))
        assert (sent[-1] == "A camel in the desert") is translated and (not translated or asked[-1] == (wish, True))


def test_a_wish_that_cant_be_translated_goes_as_it_is():
    from app import picture_plan

    async def says(text):
        async def fn(p, name, msgs, safe, extra=None):
            assert "اٹھ" in msgs[-1]["content"]
            if text is None:
                raise smart.ProviderError("x: down")
            yield text
        smart._cooldown.clear()
        return await picture_plan.in_english("اٹھ", False, "PK", fn)
    assert asyncio.run(says('"A camel."')) == "A camel." and asyncio.run(says(None)) == "اٹھ"


@pytest.mark.parametrize("text", ["میکوں ݙسو جو اڄ پٹرول دا ریٹ کیا ہے", "mekun das petrol da rate kya hay", "نن د پټرولو بیه څومره ده", "اڄ پيٽرول جي قيمت ڇا آهي", "اج موسم کینا اے"])
def test_live_facts_are_noticed_in_these_languages_too(text):
    assert planner.by_rules(text).search
