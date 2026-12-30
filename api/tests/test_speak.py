"""Answers read aloud, with the accent of their language."""
import asyncio
import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config, language, main, speak
from app.auth import User, user_or_guest

MP3 = b"ID3" + b"\0" * 400


def voice(name: str, gender: str = "Female", **more) -> dict:
    return {"ShortName": name, "Locale": "-".join(name.split("-")[:2]), "Gender": gender, "VoiceType": "Neural", "Status": "GA", **more}


LIST = [voice("ur-IN-GulNeural"), voice("ur-PK-AsadNeural", "Male"), voice("ur-PK-UzmaNeural"), voice("pa-IN-OjasNeural", "Male"), voice("pa-IN-VaaniNeural"), voice("ps-AF-LatifaNeural"),
        voice("en-US-Ava:DragonHDLatestNeural"), voice("en-US-AriaNeural"), voice("en-US-AvaMultilingualNeural"), voice("en-GB-SoniaNeural"), voice("hi-IN-SwaraNeural"), voice("es-ES-ElviraNeural"),
        voice("es-MX-DaliaNeural", StyleList=["friendly", "sad"]), voice("nl-NL-FennaNeural"), voice("de-DE-NewNeural", Status="Preview")]


@pytest.fixture
def services(monkeypatch):
    class Stand:
        def __init__(self):
            self.sent, self.microsoft, self.google = [], 200, 200

        async def answer(self, req: httpx.Request) -> httpx.Response:
            if req.url.path.endswith("/voices/list"):
                return httpx.Response(200, json=LIST) if self.microsoft != 401 else httpx.Response(401)
            who = "Google" if "googleapis" in req.url.host else "Microsoft"
            self.sent.append((who, req.content.decode(), req))
            if who == "Microsoft":
                return httpx.Response(self.microsoft, content=MP3)
            sound = base64.b64encode(b"RIFF" + b"\0" * 400).decode()
            return httpx.Response(self.google, json={"steps": [{"type": "thought"}, {"type": "model_output", "content": [{"type": "audio", "data": sound}]}]})

    s = Stand()
    monkeypatch.setattr(speak, "_client", httpx.AsyncClient(transport=httpx.MockTransport(s.answer)))
    monkeypatch.setenv("AZURE_SPEECH_KEY", "k")
    monkeypatch.setenv("AZURE_SPEECH_REGION", "Central India")
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    return s


def read(text, sample="", safe=False, country="PK", writes=None, **kw):
    async def model(_provider, _model, messages, _safe, _extra=None):
        model.asked = messages[-1]["content"]
        yield writes or "nothing"
    monkey = {"stream_fn": model}
    out = asyncio.run(speak.read(text, sample, safe, country, **kw, **monkey))
    return out, getattr(model, "asked", None)


@pytest.mark.parametrize(("text", "country", "name"), [
    ("آج موسم بہت اچھا ہے اور آپ باہر جا سکتے ہیں۔", "PK", "ur-PK-UzmaNeural"),
    ("آج موسم بہت اچھا ہے اور آپ باہر جا سکتے ہیں۔", "IN", "ur-IN-GulNeural"),
    ("The weather is great today, so you can go outside.", "PK", "en-US-AvaMultilingualNeural"),
    ("The weather is great today, so you can go outside.", "GB", "en-GB-SoniaNeural"),
    ("زه به تاسو ته ووایم چې نن هوا ښه ده.", "PK", "ps-AF-LatifaNeural"),
    ("आज मौसम बहुत अच्छा है और आप बाहर जा सकते हैं।", "PK", "hi-IN-SwaraNeural"),
    ("El clima está muy bien hoy y puedes salir con tus amigos.", "PK", "es-MX-DaliaNeural"),
    ("El clima está muy bien hoy y puedes salir con tus amigos.", "ES", "es-ES-ElviraNeural"),
    ("Het weer is mooi vandaag, dus je kunt naar buiten gaan met een vriend.", "PK", "nl-NL-FennaNeural"),
    ("ਅੱਜ ਮੌਸਮ ਬਹੁਤ ਵਧੀਆ ਹੈ।", "PK", "pa-IN-VaaniNeural"),
])
def test_every_language_has_its_own_accent(services, text, country, name):
    out, asked = read(text, country=country)
    assert out == speak.Aloud(MP3, "audio/mpeg", "Microsoft") and asked is None
    assert f'<voice name="{name}">' in services.sent[0][1] and ("friendly" in services.sent[0][1]) == ("Dalia" in name)
    assert services.sent[0][2].url.host == "centralindia.tts.speech.microsoft.com"


def test_roman_text_is_written_in_its_own_script_first(services):
    _, asked = read("Aaj mausam bohat acha hai, aap bahar ja sakte hain.", writes="آج موسم بہت اچھا ہے، آپ باہر جا سکتے ہیں۔")
    assert "Urdu in its Arabic-based script" in asked and "Uzma" in services.sent[0][1] and "آج موسم" in services.sent[0][1] and "Aaj" not in services.sent[0][1]
    _, asked = read("مینوں دسو تسی کتھے جاندے او؟", writes="ਮੈਨੂੰ ਦੱਸੋ ਤੁਸੀਂ ਕਿੱਥੇ ਜਾਂਦੇ ਹੋ?")
    assert "Gurmukhi" in asked and "Vaani" in services.sent[1][1]
    services.sent.clear()
    out, _ = read("Aaj mausam bohat acha hai, aap bahar ja sakte hain.", writes="Sure! Here is the text you asked for, in Urdu.")
    assert out is None and not services.sent and speak.last_problem["speak"] == "script: not usable"


def test_every_piece_gets_the_voice_of_the_whole_answer(services):
    read("OK!", sample="آج موسم بہت اچھا ہے اور آپ باہر جا سکتے ہیں۔ OK!")
    assert "Uzma" in services.sent[0][1]


def test_saraiki_uses_the_nearest_voice(services):
    read("میکوں ݙسو جو اڄ موسم کیویں ہے؟")
    assert "Uzma" in services.sent[0][1] and "ڈسو جو اج" in services.sent[0][1]


def test_text_cant_become_markup(services):
    read('What is <break time="9s"/> & "why" does it work with you?')
    assert "&lt;break" in services.sent[0][1] and "&amp;" in services.sent[0][1]


def test_google_steps_in_but_not_everywhere(services):
    services.microsoft = 429
    english = "The weather is great today, so you can go outside."
    out, _ = read(english)
    assert (out.by, out.kind) == ("Google", "audio/wav") and "friendly" in json.loads(services.sent[1][1])["input"][0]["content"][0]["annotations"][0]["style"]
    for kw in ({"safe": True}, {"country": "DE"}, {"country": None}):
        services.sent.clear()
        speak._resting.clear()
        assert read(english, **kw)[0] is None and [w for w, *_ in services.sent] == ["Microsoft"]
    speak._resting.clear()
    assert read("آج موسم بہت اچھا ہے اور آپ باہر جا سکتے ہیں۔")[0] is None  # Google's voices don't speak Urdu
    assert speak.last_problem["speak"] == "Microsoft: HTTP 429"


def test_sindhi_goes_to_google(services):
    assert read("اڄ موسم تمام سٺو آهي ۽ توهان ٻاهر وڃي سگهو ٿا.")[0].by == "Google" and '"gemini-3.8-flash-tts"' in services.sent[0][1]


def test_a_wrong_key_is_not_tried_again_and_again(services):
    services.microsoft = 401
    assert read("آج موسم بہت اچھا ہے۔")[0] is None and speak._resting["Microsoft"] > 0 and speak.last_problem["speak"] == "Microsoft: HTTP 401"


def test_the_endpoint_counts_letters(services, monkeypatch):
    monkeypatch.setitem(main.app.dependency_overrides, user_or_guest, lambda: User("u1", "t"))
    client, body = TestClient(main.app), {"text": "The weather is great today.", "country": "PK"}
    r = client.post("/speak", json=body)
    assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg" and r.content == MP3
    assert client.get("/status").json()["speak"]["letters_today"] == 27
    monkeypatch.setattr(config, "SPEAK_DAILY_LETTERS", 40)
    assert client.post("/speak", json=body).status_code == 429
    services.microsoft = services.google = 500
    main.app.dependency_overrides[user_or_guest] = lambda: None
    assert client.post("/speak", json=body).status_code == 503  # a visitor; and it is given back
    assert client.get("/status").json()["speak"]["letters_today"] == 27
    assert client.post("/speak", json={"text": "x" * 901}).status_code == 422


def test_without_keys_the_browser_is_told_at_once(services, monkeypatch):
    monkeypatch.delenv("AZURE_SPEECH_KEY")
    assert read("آج موسم بہت اچھا ہے۔")[0] is None and not services.sent


def test_languages_of_answers():
    for text, name in (("Погода сегодня хорошая, и это не всё, что можно сказать.", "Russian"), ("Сьогодні гарна погода, і це не все, що можна сказати.", "Ukrainian"),
                       ("Thời tiết hôm nay rất đẹp và bạn có thể đi ra ngoài với những người bạn.", "Vietnamese"), ("आज हवामान छान आहे आणि तुम्ही बाहेर जाऊ शकता.", "Marathi"),
                       ("Pogoda jest dziś ładna i można wyjść na spacer, ale nie na długo.", "Polish"), ("12345", None)):
        assert language.of_answer(text) == name, text
