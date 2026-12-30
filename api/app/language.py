"""Which language to answer in: the one the user chose, or else the one they wrote their last message in.

Models drift to the language of earlier messages, memories or sources, so they are told the language by name.
"""
import re

_WORD = re.compile(r"[^\W\d_]+", re.UNICODE)


def _words(strong: str, weak: str = "") -> dict[str, float]:
    return {**{w: 0.5 for w in weak.split()}, **{w: 1.0 for w in strong.split()}}


# Everyday words that give a language away (1), and short ones that other languages use too (0.5).
# Roman Urdu has no fixed spelling, so its common spellings are listed.
_COMMON: dict[str, dict[str, float]] = {
    "Roman Urdu": _words(
        """hai hain hay hy hn hun hoon tum kon nahi nahin nai nhi kya kia kyun kyu kiu kyon kaise kese kesy kaisa kesa mujhe mujhy mjhe mjhy
        mera meri mere mery tumhara tera teri aap aapka apka apki apke apko humara hamara hamari hamen humain karo kro karna krna kardo krdo karein karen
        raha rha rahi rhi rahe rhe tha thi thy hoga hogi hoge gaya gya gayi gye wala wali wale waly bhai yaar acha accha achi theek thek thik batao btao
        bata bta chahiye chahye chaiye kitna kitni kitne kitny kaun konsa konsi kaunsa kahan kidhar abhi bohat bohot bht bhot bahut lekin magar agar matlab
        mtlb likho likh samjhao samjha liye liay isko usko iska uska yeh woh aaj kal qeemat zaroor shukriya chalo dekho suno zyada ziada thora
        thoda kuch koi sabse phir kyunke warna wahan yahan jaise aisa waisa dono lega legi dega degi karega karegi karenge jayega jayegi jaye sakta sakti
        sakte hota hoti hote karta karti karte jata jati jate milta milti milega milegi chahta chahti pata samajh samjh bara baray achay achy achi dost ghar""",
        "ka ki ke ky ko se sy mein mai main me par pr ap hum ham ye wo woo jo ni or aur kr kar ho hu de do ek aik sub sab tu to bhi hi sath saath kaam bolo the le na"),
    "English": _words(
        """the what how why when where who which with you your my this that please does have would should tell give write about from
        explain are can could there their were not it's i'm don't what's but because more some any make they these those into than hello hey thanks
        latest news weather price prices today tomorrow yesterday now right best good great new first time people think know help need want list show find
        between without after before every much many most other through while being been did going using better should i've can't isn't doesn't""",
        "a an is in on to me i do be or if so no yes of for and was will has had am like it we at by as hi use get one two up out near under"),
    "Spanish": _words("el los las una qué que por para con cómo está cuál cuáles dónde cuándo quiero puedes hola gracias pero más también como del y es muy hacer dime soy",
                      "la de en un se me mi no lo a o al ser son"),
    "French": _words("le les est une des pour dans que qui quel quelle quels je tu vous nous avec sur pas c'est comment pourquoi où bonjour merci mais et du au aux peux être fait",
                     "la de en un se me ne ce il elle on"),
    "German": _words("der die das ist und nicht ein eine einen mit für auf wie ich du wir sie es den dem zu von kann kannst warum wo wann bitte danke auch sind mir mich oder aber beste",
                     "was in an so um am im"),
    "Portuguese": _words("uma não como fazer para você os as é com por mais isso obrigado olá qual quais onde quando quero pode seu sua ao dos das em fazer meu minha está",
                         "o a e de do da um no na se me que"),
    "Italian": _words("il che di è una per come non sono gli della nel con cosa perché quando dove voglio puoi ciao grazie più anche questo mio mia qual fare",
                      "la le un in a e se mi si lo da i al"),
    "Turkish": _words("bir ve bu için ne nasıl değil var mı mi mu çok ben sen neden nerede bana benim ile gibi kadar daha merhaba teşekkürler olarak nedir",
                      "da de ki o en"),
    "Indonesian": _words("yang dan ini itu dengan untuk tidak apa saya kamu bagaimana adalah dari bisa ada akan pada buat tolong terima kasih kenapa anda berapa jika cara membuat",
                         "di ke mau dia juga atau"),
}

_URDU = re.compile(r"[ٹڈڑںےۓھہ]")
_PERSIAN = re.compile(r"[پچژگ]")
_ARABIC = re.compile(r"[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]")
_DEVANAGARI = re.compile(r"[\u0900-\u097f]")
_HINDI = re.compile(r"(?:^|\s)(?:है|हैं|का|की|के|में|नहीं|क्या|को|से|और|मुझे|आप)(?=\s|$|[।?!,.])")
_SCRIPTS = (("Japanese", re.compile(r"[\u3040-\u30ff]"), 0.1), ("Korean", re.compile(r"[\uac00-\ud7af]"), 0.4),
            ("Chinese", re.compile(r"[\u4e00-\u9fff]"), 0.4), ("Bengali", re.compile(r"[\u0980-\u09ff]"), 0.4),
            ("Punjabi", re.compile(r"[\u0a00-\u0a7f]"), 0.4), ("Tamil", re.compile(r"[\u0b80-\u0bff]"), 0.4),
            ("Greek", re.compile(r"[\u0370-\u03ff]"), 0.4), ("Hebrew", re.compile(r"[\u0590-\u05ff]"), 0.4),
            ("Thai", re.compile(r"[\u0e00-\u0e7f]"), 0.4))


def _one(text: str, country: str | None) -> str | None:
    letters = sum(c.isalpha() for c in text)
    if not letters:
        return None
    if len(_ARABIC.findall(text)) > letters * 0.4:
        # Urdu, Arabic and Persian share a script; only letters that settle it count.
        return "Urdu" if _URDU.search(text) else None if _PERSIAN.search(text) else "Arabic"
    if len(_DEVANAGARI.findall(text)) > letters * 0.4:
        return "Hindi" if _HINDI.search(text) else None  # Marathi and Nepali use it too
    for name, script, share in _SCRIPTS:
        if len(script.findall(text)) > letters * share:
            return name
    words = [w.lower() for w in re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)?", text)][:80]
    words = [w.replace("’", "'") for w in words]
    if not words:
        return None
    score = {name: sum(common.get(w, 0) for w in words) for name, common in _COMMON.items()}
    sure = {name: any(common.get(w) == 1 for w in words) for name, common in _COMMON.items()}
    first, second = sorted(score, key=lambda n: score[n], reverse=True)[:2]
    share, lead = score[first] / len(words), score[first] - score[second]
    if not sure[first] or lead < 0.5 or share < (0.15 if score[first] >= 2 and lead >= 1 else 0.2):
        return None
    if score[first] < 1.5 and len(words) > 4:
        return None
    return "Roman Hindi" if first == "Roman Urdu" and country == "IN" else first


def detect(messages: list[str], country: str | None = None) -> str | None:
    """The language of the newest message. A very short one ("ok", "yes") takes it from the messages before it.

    Returns None when these simple rules can't tell; the model is then told to follow the last message by itself.
    """
    if not messages:
        return None
    text = messages[-1].strip()
    words = text.split()
    if len(words) > 40:
        # Usually a pasted text with a request before or after it: "translate this: …". The request tells the language.
        lines = [x for x in text.splitlines() if x.strip()]
        start, end = re.split(r"[:\n]", text, maxsplit=1)[0], lines[-1] if len(lines) > 1 else ""
        asks = {_one(part, country) for part in (start if len(start.split()) <= 25 else " ".join(words[:14]),
                                                 end if 0 < len(end.split()) <= 25 else " ".join(words[-14:]) if len(start.split()) > 25 else "")} - {None}
        if len(asks) > 1:
            return None  # they differ: don't guess
        found = asks.pop() if asks else _one(text[:1500], country)
    else:
        found = _one(text, country)
    if found or len(_WORD.findall(messages[-1])) > 3:
        return found
    return _one(" ".join(m[:500] for m in messages[-4:]), country)


_NOTES = {
    "Roman Urdu": "Roman Urdu (Urdu written with English letters, never in Arabic script)",
    "Roman Hindi": "Roman Hindi (Hindi written with English letters, never in Devanagari script)",
    "Urdu": "Urdu (in Urdu script)",
}


def rule(language: str | None, chosen: bool) -> str:
    """The last lines of the instructions, where models follow them best."""
    if not language:
        return ("\n\nLANGUAGE: answer in the language and script of the user's last message, whatever language earlier messages, "
                "memories or sources are in.")
    why = "The user chose this language for every answer." if chosen else "The user's last message is in this language."
    return (f"\n\nLANGUAGE: write your whole answer in {_NOTES.get(language, language)}. {why} Earlier messages, memories and sources may be in "
            "other languages: don't switch to them. Only if this message itself asks for another language, or for a translation, use that language for it.")
