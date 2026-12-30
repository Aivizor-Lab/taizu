"""Which language to answer in: the one the user chose, or else the one they wrote their last message in.

Models drift to the language of earlier messages, memories or sources, so they are told the language by name. Small
languages drift most, to a larger neighbour: Saraiki to Urdu or Punjabi, Pashto to Dari. Those get a few more words.
"""
import re

_WORD = re.compile(r"[^\W\d_]+", re.UNICODE)


def _words(strong: str, weak: str = "", only: str = "") -> dict[str, float]:
    return {**{w: 0.5 for w in weak.split()}, **{w: 1.0 for w in strong.split()}, **{w: 2.0 for w in only.split()}}


# Everyday words that give a language away (1), short ones that other languages use too (0.5), and for languages that share
# most words with a larger neighbour, the ones that only they have (2). Languages of Pakistan have no fixed spelling in
# English letters, so their common spellings are listed.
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
    "Roman Saraiki": _words(
        """kithan kithaan kithaun kithun kiwen kinwen keenwen kenwen kadan kadaan wenda wendi wende wanj wanjna desan desaan desun denda dendi dende hosi hosan aakhan aakhain aakhsan akhain akhsan hik hikko
        meda medi mede meday teda tedi tede teday asada asadi asade tusan tusaan tussan tusaa bahun bahoon gaalh galh gaalhin chhohar chohar chhuhar sagda sagdi sagde kainhi kayni koyni""",
        """kanun kanoon kano kun koon wich vich ich naal nal da di de te jo hin hun han changa changi wadda waddi sain saeen saein sayin kujh kuj kiven kivein venda vendi vende thi peya paya ae aj kal baal asan
        assan ghin kite kya kia hay he ha main mai kaun kon rate das daso""",
        """mekun mekoon mekon mikun mikoon mekku tekun tekoon tekon tikun tikoon sakun sakoon sakon tuhakun tuhakoon tuhakon tohakun tohakoon tahakun unkun unkoon inkun inkoon thinda theenda thenda thindi
        theendi thendi thinde theende thiya thia thiye thisi theesi thesi thivan thiwan vesan vesaan wesan wesaan vaisan waisan vesi wesi vaisi waisi vesun wesun vainda vaindi vainde vanj wanjan vanjan
        karesan karesaan karesi karesun karesen kresan kresi karenda karendi karende krenda krendi krende"""),
    "Roman Punjabi": _words(
        """kiddan kidda kiddaan kithe kithey kithay kithon kadon kadoon tusi tussi tusin tuseen aseen asin tuhada tuhadi tuhade tuwada twada twadi tvada sadda saddi sadde ohda ohdi ohde ehda ehdi ehde hunda hundi hunde karda kardi karde
        karanga karangi karange krda krdi krde jaanda janda jandi jaandi jaande jande aunda aundi aunde hega haiga haigi dasso dassi dasna gallan puttar munda kudi kuri veere paaji ajj ikk kinna kinni
        kinne kinney vicho vichon kollon jadon odon hoya hoyi hoye laggda lagda lagdi chaida chahida chahidi chahide keho kehda kehdi kehra kehri""",
        "menu vich wich naal nal da di de te si san ae oh eh hun aj kal changa changi vadda vaddi gal gall das kol layi vaste assi asi sada sadi kive kiven kivain kujh kuj nai nahi ki kidaan rabb mera meri tera teri main mai hai kaun kon",
        "mainu mainoo mennu mainnu tainu tenu tennu tainnu sanu sannu saanu tuhanu tuhannu tuanu twanu tohanu ohnu ohnoo ehnu kinnu"),
    "Roman Pashto": _words(
        """zama zma taso tasu tasе moong mung munga munzha sanga senga singa tsanga kawam kawom kawi kawal kawama manana nishta nashta shta wayam wayama wayi rasha larsha khabara khabare
        pukhto hagha dagha dalta halta ghwaram ghwarum ghwari ghwaram raka wakra wakrai wakre krem krum laram staso stase zamong zamung khwakh khwakhegi kegi keegi kigi shom shum kwalai kwale
        yem yai kala khpal khpala khpale ghatа lagia aodo""",
        "za ta te da de pa ke ki kha che chi yam sta der dera wale na no ow aw nan os kor zoi lar kom kum tso somra"),
    "Roman Sindhi": _words(
        """aahe aahay ahay aahiyan ahiyan aahyan aahyo ahyo aahin kehro kehri kiyan kiyen kean kadahin kadhen kadhahin tawhan tavhan tawahan tawhanjo tawhanji tunhinjo tunhinji tuhinjo tuhinji tuhnjo
        munhinjo munhinji muhinjo muhinji muhnjo muhnji mahnjo mahnji mukhe moonkhe tokhe asanjo asaanjo asanji huna karyan karyo kayo budhaye budhayo budhai khapay khape khapey ghurjay thiyo thiyan
        theendo thindo theendi kando kandi kanda vendo wendo budhayam hinan hunan chhaa chho cholai""",
        "ahe cha chha jo ji ja khe mein saan san maan asaan asan kithe hik hin hun te ain ayn na ta tho thi tha halo acho bhalo likhi saeen sain"),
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

# The same for languages in Arabic letters. People type them on each other's keyboards, so letters alone don't settle it:
# Saraiki typed on an Urdu keyboard has no ٻ or ݙ. _fold makes such spellings alike.
_FOLD = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ہ": "ه", "ۀ": "ه", "ۂ": "ه", "ە": "ه", "ۓ": "ے", "ٻ": "ب", "ڄ": "ج", "ڳ": "گ", "ڱ": "گ", "ݙ": "ڈ", "ڋ": "ڈ", "ݨ": "ن", "ڻ": "ن"})
_MARKS = re.compile(r"[\u064b-\u0652\u0670\u0640]")  # vowel signs and the stretching line


def _fold(text: str) -> str:
    return _MARKS.sub("", text).translate(_FOLD)


_COMMON_ARABIC: dict[str, dict[str, float]] = {name: {_fold(w): n for w, n in words.items()} for name, words in {
    "Urdu": _words(
        """ہیں ہوں تھا تھے اور یہ وہ مجھے کو سے کا آپ ہم تم مجھ اپنا اپنی اپنے کیسے کیسا کہاں کب اگر لیکن بھی جس اس ان کچھ کرو کریں کرنا کرتا کرتی کرتے کرنے چاہیے ہوتا ہوتی ہوتے رہا رہی رہے
        دیا لیے ساتھ بعد میں بہت کتنا کتنی کتنے کونسا بتاؤ بتائیں کہ پر والا والی والے کیونکہ جب تک ایک دو سکتا سکتی سکتے گا""",
        "ہے کیا نہیں کی کے نے تھی گی گے گیا گئی گئے میرا میری میرے نام کون کیوں ہو کر جو سب ہی تو کوئی دی آج کل"),
    "Saraiki": _words(
        """کنوں کیتے سانگے ہک ہکو ونجݨ ونج ونڄو ونجے ونجو ویسی ویساں ویسن ویسوں ویندا ویندی ویندے ویندن تھیا تھئی تھئے تھیندا
        تھیندی تھیندے تھیندن تھیسی تھیسن تھیوݨ تھیوے تھیون کریساں کریسی کریسیں کریسوں کریسو کریسن کریندا کریندی کریندے کریندن کریندیاں ݙیساں ݙیسی ݙیسن ݙیندا ݙیندی ݙیندے ݙیوݨ ݙیکھݨ ݙیکھو ݙیو ݙسو ݙسا
        آکھݨ آکھیا آکھدن اوندا اوندی اوندے ایندا ایندی ایندے کتھاں کݙاں ٻہوں ٻہوت میݙا میݙی میݙے تیݙا تیݙی تیݙے تساں ڳالھ ڳالھیں ڳال سڳدا سڳدی سڳدے سڳداں چھوہر چھوہیر کائنی کوئنی کائے ہوسی ہوسن ہوسیں
        کہیں توڑیں پئے کیجھا کینجھا ہووݨ رہوݨ گھنݨ گھن گھنو الاوݨ الاوو تھی جیندے جیندا دسو""",
        "دا دی دے وچ اچ تے اے نال توں جو ہا ہن کیا ہے اساں اساݙا اساݙی اساݙے تہاݙا تہاݙی تہاݙے چنگا چنگی چنگے وݙا وݙی وݙے ٻال کیویں کیہڑا جیہڑا جیہڑے اڄ کل انہاں سئیں سائیں کرݨ ہاں میں کوئی اتے ایں نہیں کون کیوں ناں",
        "کوں میکوں تیکوں ساکوں تہاکوں توہاکوں تساکوں اوکوں ایکوں انہاکوں ویساں ویسوں تھیندا تھیندی تھیندے تھیسی تھیوݨ کریساں کریسی کریسوں کریسن کریندا کریندی کریندے ݙیساں ݙیسی میݙا میݙی میݙے تیݙا تیݙی تیݙے"),
    "Punjabi (Shahmukhi)": _words(
        """اوہناں ایہناں ایہہ ایہ اوہ نیں کیہ کیہہ کتھے کدوں اسیں تسیں تسی توسی اوہدا اوہدی اوہدے ایہدا ایہدی ایہدے کسے ہوندا ہوندی ہوندے
        کردا کردی کردے جاندا جاندی جاندے آوندا آوندی آوندے رہیا کیتیاں سی سن دسو دس کڑی منڈا پتر کنا کنی کنے کینا اک اکو دوجا دوجے لئی ایس اوس ہووے ہووے ہویا گلاں کراں گا جاواں جوگا سگوں پئی سکدا سکدی سکدے ول""",
        "دا دی دے وچ تے اے نال توں ہن کی چنگا چنگی چنگے وڈا وڈی وڈے کیویں کیہڑا جیہڑا جیہڑے گل ساڈا ساڈی ساڈے تہاڈا تہاڈی تہاڈے نئیں نہیں ہاں میں کوئی میرا میری اج کل گا گے گی گیا جے کون کیوں ناں",
        "نوں مینوں تینوں سانوں تہانوں توہانوں تسانوں اوہنوں ایہنوں"),
    "Pashto": _words(
        """چې څه څنګه زه موږ مونږ تاسو تاسې هغه دغه سره یم یې شي کوي کړي کړه مننه ستا زما ستاسو چیرته چېرته ولې نن سبا اوس ډېر ډیر غواړم کولای کوم کوم کوه ووایه ولیکه لیکه پوښتنه کښې لپاره شته نشته کیږي
        خپل خپله خپلې څومره څوک کوي دي وکړه راته""",
        "د په کې دا ده دی نه ته وي او که یو یوه پر له هم بل ښه کله"),
    "Persian": _words(
        """است را که این آن برای می های ها چه چطور چگونه کجا نمی هستم هست هستند شما باید کنم کنید کنی بود شد شده از به در چیست کردن دارد دارم کن بنویس لطفا چرا خواهم میخواهم چقدر کنند خواهد شود کرد بر نیست امروز فردا دیروز چطوره چیه کجاست میشه بگو برایم""",
        "من ما با خود یک هم یا اگر سلام خوب تو و او هر کی نام"),
    "Sindhi": _words(
        """آهي آهن آهيان آهيو آهيون منهنجو منهنجي منهنجا تنهنجو تنهنجي توهان توهانجو اسان اسانجو پنهنجو پنهنجي نالو مون مونکي توکي کان سان اهو اها هئي هيو لاء کپي کپن وڃي اچي سنڌي چئو ٻڌاءِ""",
        "جو جي جا کي تي هن هو نه ته ۽ هي"),
    "Arabic": _words(
        """في فی إلى هذا هذه هل كيف التي الذي أنا أنت أن إن ماذا متى أين لماذا نعم أريد ممكن اليوم كان ليس عن ذلك هناك يمكن كل بين حول لي لك هي أو ثم قد أكتب اكتب عندي""",
        "من ما هو مع لا لم كم يا و سعر على"),
}.items()}

_ARABIC = re.compile(r"[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]")
_URDU = re.compile(r"[ٹڈڑںےۓھہ]")
_PERSIAN = re.compile(r"[پچژگ]")
# Letters that only one of them has.
_OWN = (("Sindhi", re.compile(r"[۽۾ڀٺٿڦڃڇڌڊڏڙڪ]")), ("Kashmiri", re.compile(r"[ٲۄؠ]")), ("Uyghur", re.compile(r"[ۈۋڭ]")), ("Central Kurdish", re.compile(r"[ێڵڕڤ]")),
        ("Pashto", re.compile(r"[ځڅډړږښټڼۍ]")), ("Saraiki", re.compile(r"[ٻڄڳڱݙڋ]")))
_DEVANAGARI = re.compile(r"[\u0900-\u097f]")
_HINDI = re.compile(r"(?:^|\s)(?:है|हैं|का|की|के|में|नहीं|क्या|को|से|और|मुझे|आप)(?=\s|$|[।?!,.])")
_SCRIPTS = (("Japanese", re.compile(r"[\u3040-\u30ff]"), 0.1), ("Korean", re.compile(r"[\uac00-\ud7af]"), 0.4),
            ("Chinese", re.compile(r"[\u4e00-\u9fff]"), 0.4), ("Bengali", re.compile(r"[\u0980-\u09ff]"), 0.4),
            ("Punjabi (Gurmukhi)", re.compile(r"[\u0a00-\u0a7f]"), 0.4), ("Gujarati", re.compile(r"[\u0a80-\u0aff]"), 0.4), ("Tamil", re.compile(r"[\u0b80-\u0bff]"), 0.4),
            ("Telugu", re.compile(r"[\u0c00-\u0c7f]"), 0.4), ("Kannada", re.compile(r"[\u0c80-\u0cff]"), 0.4), ("Malayalam", re.compile(r"[\u0d00-\u0d7f]"), 0.4),
            ("Sinhala", re.compile(r"[\u0d80-\u0dff]"), 0.4), ("Greek", re.compile(r"[\u0370-\u03ff]"), 0.4), ("Hebrew", re.compile(r"[\u0590-\u05ff]"), 0.4),
            ("Thai", re.compile(r"[\u0e00-\u0e7f]"), 0.4), ("Lao", re.compile(r"[\u0e80-\u0eff]"), 0.4), ("Khmer", re.compile(r"[\u1780-\u17ff]"), 0.4),
            ("Burmese", re.compile(r"[\u1000-\u109f]"), 0.4), ("Amharic", re.compile(r"[\u1200-\u137f]"), 0.9), ("Georgian", re.compile(r"[\u10a0-\u10ff]"), 0.4),
            ("Armenian", re.compile(r"[\u0530-\u058f]"), 0.4))


def _best(words: list[str], common: dict[str, dict[str, float]]) -> tuple[str, float, float, bool]:
    """The language with the most known words: (name, score, lead over the next one, whether a word settles it)."""
    score = {name: sum(known.get(w, 0) for w in words) for name, known in common.items()}
    first, second = sorted(score, key=lambda n: score[n], reverse=True)[:2]
    return first, score[first], score[first] - score[second], any(common[first].get(w, 0) >= 1 for w in words)


def _in_arabic_letters(text: str) -> str | None:
    for name, own in _OWN:
        if own.search(text):
            return name
    first, score, lead, _ = _best(_WORD.findall(_fold(text))[:80], _COMMON_ARABIC)
    if score >= 1:
        return first if lead >= 0.5 else None  # None: two of them fit equally well, so the model decides
    return "Urdu" if _URDU.search(text) else None if _PERSIAN.search(text) else "Arabic"


def _one(text: str, country: str | None) -> str | None:
    letters = sum(c.isalpha() for c in text)
    if not letters:
        return None
    if len(_ARABIC.findall(text)) > letters * 0.4:
        return _in_arabic_letters(text)
    if len(_DEVANAGARI.findall(text)) > letters * 0.4:
        return "Hindi" if _HINDI.search(text) else None  # Marathi and Nepali use it too
    for name, script, share in _SCRIPTS:
        if len(script.findall(text)) > letters * share:
            return name
    words = [w.lower().replace("’", "'") for w in re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)?", text)][:80]
    if not words:
        return None
    first, score, lead, sure = _best(words, _COMMON)
    share = score / len(words)
    if not sure or lead < 0.5 or share < (0.15 if score >= 2 and lead >= 1 else 0.2):
        return None
    if score < 1.5 and len(words) > 4:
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


# Everyday words of languages that detect() leaves to the model, for choosing the voice that reads an answer aloud.
_MORE = {name: frozenset(words.split()) for name, words in {
    "Dutch": "het een van niet dat zijn voor met ook maar naar je wordt deze kunt", "Polish": "się nie jest na że do jak są lub oraz dla które może przez",
    "Czech": "je se že na jako jsou nebo který pro také může jsem ale při", "Slovak": "je sa že na ako sú alebo ktorý pre tiež môže som ale pri", "Swedish": "och är att det som för inte med av på kan eller du har",
    "Danish": "og er at det som for ikke med af på kan eller du har", "Norwegian": "og er å det som for ikke med av på kan eller du har", "Finnish": "ja on ei että se ovat tai kun myös voi mutta joka",
    "Hungarian": "a az és hogy nem egy is van meg vagy ez lehet mint", "Romanian": "și este nu că în pentru cu sau sunt care din mai poate", "Vietnamese": "là và của không có được cho trong các với một những bạn",
    "Filipino": "ang ng sa mga na ay hindi para ito kung ka mo", "Swahili": "na ya kwa ni wa katika kuwa hii ili au za kama", "Croatian": "je i da se na su za nije ili kao što koji može",
    "Catalan": "els amb és per que una les dels més també però això", "Malay": "yang dan boleh untuk dengan ini adalah tidak awak ialah kerana", "Afrikaans": "die nie en het van is vir met jy wat ook kan",
    "Russian": "и в не на что это как для или с можно если", "Ukrainian": "і в не на що це як для або з можна якщо та є", "Bulgarian": "и в не на че това как за или с може ако е да се", "Serbian": "и у не на да је за се или као што може су",
    "Marathi": "आहे आणि नाही आहेत किंवा करा मध्ये हे तुम्ही", "Nepali": "छ हो गर्न छन् पनि यो लागि तपाईं हुन्छ",
}.items()}


def of_answer(text: str, country: str | None = None) -> str | None:
    """The language of a longer text, such as an answer. None when no words settle it."""
    text = text[:1500]
    if found := _one(text, country):
        return found
    words = [w for w in (w.strip(".,;:!?()[]*#_\"'“”«»।-").lower() for w in text.split()) if w]
    score = sorted(((sum(w in known for w in words) / max(len(words), 1), name) for name, known in _MORE.items()), reverse=True)
    return score[0][1] if score[0][0] >= 0.12 and score[0][0] > score[1][0] else None


def nearest_urdu(text: str) -> str:
    """Saraiki's own letters as the nearest ones of Urdu, for a voice that only knows those."""
    return text.translate({ord(a): b for a, b in zip("ٻڄڳڱݙڋݨڻ", "بجگگڈڈنن", strict=True)})


_CODES = {"ur": "Urdu", "hi": "Hindi", "pa": "Punjabi", "ps": "Pashto", "sd": "Sindhi", "fa": "Persian", "ar": "Arabic", "ne": "Nepali", "mr": "Marathi", "en": "English"}
_LATIN_TOO = ("Urdu", "Hindi", "Punjabi", "Saraiki", "Pashto", "Sindhi")


def spoken(heard: str | None, text: str) -> str | None:
    """The language of a voice note, named after the letters its words were written in. For words that alone don't settle it."""
    name = _CODES.get((heard or "").lower(), (heard or "").strip().title())
    if not re.fullmatch(r"[A-Z][A-Za-z ()-]{3,39}", name) or not text:
        return None
    letters = [c for c in text if c.isalpha()]
    latin = sum(c < "\u0250" for c in letters) > len(letters) * 0.6
    if latin and name in _LATIN_TOO:
        return f"Roman {name}"
    if name == "Punjabi":
        return "Punjabi (Gurmukhi)" if re.search(r"[\u0a00-\u0a7f]", text) else "Punjabi (Shahmukhi)"
    return name


# Languages every model writes well. For all others the router asks models that know many languages first.
_LARGE = frozenset(
    """English Spanish French German Portuguese Italian Dutch Russian Ukrainian Polish Czech Slovak Hungarian Romanian Bulgarian Serbian Croatian Greek Turkish Arabic
    Hebrew Persian Urdu Hindi Bengali Bangla Chinese Japanese Korean Vietnamese Thai Indonesian Malay Filipino Swedish Danish Norwegian Finnish Catalan""".split()
) | {"Roman Urdu", "Roman Hindi", "Chinese (Simplified)", "Chinese (Traditional)"}


def is_small(language: str | None) -> bool:
    return bool(language) and language not in _LARGE


_NOTES = {
    "Roman Urdu": "Roman Urdu (Urdu written with English letters, never in Arabic script)",
    "Roman Hindi": "Roman Hindi (Hindi written with English letters, never in Devanagari script)",
    "Roman Saraiki": "Roman Saraiki (Saraiki written with English letters, never in Arabic script)",
    "Roman Punjabi": "Roman Punjabi (Punjabi written with English letters; not Urdu or Hindi)",
    "Roman Pashto": "Roman Pashto (Pashto written with English letters, never in Arabic script)",
    "Roman Sindhi": "Roman Sindhi (Sindhi written with English letters, never in Arabic script)",
    "Urdu": "Urdu (in Urdu script)",
    "Saraiki": "Saraiki (سرائیکی, in its own Arabic-based script)",
    "Punjabi (Shahmukhi)": "Punjabi (پنجابی, in the Shahmukhi script used in Pakistan; not Urdu)",
    "Punjabi (Gurmukhi)": "Punjabi (ਪੰਜਾਬੀ, in Gurmukhi script)",
    "Pashto": "Pashto (پښتو; not Dari, Persian or Urdu)",
    "Sindhi": "Sindhi (سنڌي, in its Arabic-based script; not Urdu)",
}

# Checked against the Saraiki translation of the Universal Declaration of Human Rights and Wiktionary's tables.
_SARAIKI = (
    "\nSaraiki is a language of its own. Don't slip into Urdu or Punjabi:\n"
    "- to کوں (میکوں، تیکوں، ساکوں، تہاکوں، اوکوں), never کو or نوں. of دا، دی، دے (میݙا، تیݙا، اساݙا، تہاݙا، اوندا). in وچ. from کنوں. for کیتے. with نال. and تے. that جو.\n"
    "- is ہے, are ہن. Verbs end in ݨ: کرݨ do, ونڄݨ go, ݙیوݨ give, گھنݨ take, آکھݨ say, ݙیکھݨ see, تھیوݨ become. Habit: کریندا، ویندا، ݙیندا، تھیندا.\n"
    "- Future: میں کریساں، توں کریسیں، او کریسی، اساں کریسوں، تساں کریسو، او کریسن; the same way ویسی، ݙیسی، ہوسی، تھیسی. Never گا، گی، گے.\n"
    "- what کیا, where کتھاں, how کیویں, why کیوں, which کیہڑا, one ہک, two ݙو, now ہݨ, today اڄ, very ٻہوں, good چنگا, big وݙا, child ٻال, matter ڳالھ, can سڳدا.\n"
    "- Use its letters ٻ ڄ ݙ ڳ ݨ. If you don't know a word in Saraiki, use a simpler one or the common loan word. Never invent words."
)
_ROMAN_SARAIKI = (
    "\nSaraiki is a language of its own. Don't slip into Urdu or Punjabi:\n"
    "- to kun (mekun, tekun, sakun, tuhakun, unkun), never ko or nu. of da, di, de (meda, teda, asada, tuhada, unda). in wich. from kanun. for kite. with naal. and te. that jo.\n"
    "- is hay, are hin. Verbs: karan do, wanjan go, dewan give, ghinan take, aakhan say, dekhan see, thiwan become. Habit: karenda, wenda, denda, thinda.\n"
    "- Future: main karesan, tun karesen, o karesi, assan karesun, tussan kareso, o karesin; the same way wesi, desi, hosi, thisi. Never ga, gi, ge.\n"
    "- what kya, where kithan, how kiwen, why kyun, which kehra, one hik, two du, now hun, today aj, very bahun, good changa, big wadda, child baal, matter gaalh, can sagda.\n"
    "- If you don't know a word in Saraiki, use a simpler one or the common loan word. Never invent words."
)
_GUIDES = {"Saraiki": _SARAIKI, "Roman Saraiki": _ROMAN_SARAIKI}


def rule(language: str | None, chosen: bool) -> str:
    """The last lines of the instructions, where models follow them best."""
    if not language:
        return ("\n\nLANGUAGE: answer in the language and script of the user's last message, whatever language earlier messages, "
                "memories or sources are in.")
    why = "The user chose this language for every answer." if chosen else "The user's last message is in this language."
    return (f"\n\nLANGUAGE: write your whole answer in {_NOTES.get(language, language)}. {why} Earlier messages, memories and sources may be in "
            "other languages: don't switch to them. Only if this message itself asks for another language, or for a translation, use that language for it."
            + _GUIDES.get(language, ""))
