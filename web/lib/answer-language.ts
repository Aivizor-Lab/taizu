// The language TAIZU answers in: the one the user chose, or "" for the language of their message.
// Kept in this browser, and in the account of signed-in users so their other devices follow.
import { supabase } from "./supabase";

const KEY = "taizu-answer-language", CHANGED = "taizu-answer-language-change";

export function answerLanguage(): string {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}

export function onAnswerLanguage(tell: () => void): () => void {
  window.addEventListener(CHANGED, tell);
  window.addEventListener("storage", tell);
  return () => { window.removeEventListener(CHANGED, tell); window.removeEventListener("storage", tell); };
}

function keep(name: string) {
  try { if (name) localStorage.setItem(KEY, name); else localStorage.removeItem(KEY); } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

export async function chooseAnswerLanguage(name: string): Promise<void> {
  keep(name);
  const sb = supabase();
  if (!sb || !(await sb.auth.getSession()).data.session) return;
  const { error } = await sb.auth.updateUser({ data: { answer_language: name } });
  if (error) throw error;
}

/** After signing in: the account's choice, if it has one, is used on this device too. */
export function followAccount(saved: unknown) {
  if (typeof saved === "string" && saved !== answerLanguage() && (!saved || names().has(saved))) keep(saved);
}

/** early: the models know this language, but still make more mistakes in it. */
export type Language = { name: string; own: string; early?: boolean };

// Languages the models can write well enough. A second value is our own name for it, a third what its speakers call it,
// for the ones many browsers have no name for.
const LIST: (string | [code: string, name: string, own?: string])[] = [
  "af", ["sq", "Albanian", "Shqip"], "am", "ar", ["hy", "Armenian", "Հայերեն"], ["as", "Assamese", "অসমীয়া"], "az", ["eu", "Basque", "Euskara"], ["be", "Belarusian", "Беларуская"], "bn", "bs", "bg",
  ["my", "Burmese", "မြန်မာ"], "ca", "ceb", ["zh-Hans", "Chinese (Simplified)"], ["zh-Hant", "Chinese (Traditional)"], "hr", "cs", "da", "nl", "en", "eo", "et", "fil", "fi", "fr", ["gl", "Galician", "Galego"],
  ["ka", "Georgian", "ქართული"], "de", "el", "gu", ["ht", "Haitian Creole", "Kreyòl ayisyen"], "ha", "he", "hi", "hu", ["is", "Icelandic", "Íslenska"], "ig", "id", ["ga", "Irish", "Gaeilge"], "it", "ja",
  ["jv", "Javanese", "Basa Jawa"], "kn", "kk", ["km", "Khmer", "ខ្មែរ"], ["rw", "Kinyarwanda", "Ikinyarwanda"], "ko", ["ku", "Kurdish", "Kurdî"], ["ky", "Kyrgyz", "Кыргызча"], ["lo", "Lao", "ລາວ"],
  ["la", "Latin", "Latina"], "lv", "lt", ["lb", "Luxembourgish", "Lëtzebuergesch"], ["mk", "Macedonian", "Македонски"], "mg", "ms", "ml", ["mt", "Maltese", "Malti"], ["mi", "Māori", "Te reo Māori"], "mr",
  ["mn", "Mongolian", "Монгол"], ["ne", "Nepali", "नेपाली"], ["nb", "Norwegian"], ["ny", "Nyanja", "Chichewa"], ["or", "Odia", "ଓଡ଼ିଆ"], ["ps", "Pashto", "پښتو"], "fa", "pl", "pt", ["pa", "Punjabi (Gurmukhi)"],
  ["pa-Arab", "Punjabi (Shahmukhi)"], "ro", "ru", ["sm", "Samoan", "Gagana Samoa"], ["gd", "Scottish Gaelic", "Gàidhlig"], "sr", ["sn", "Shona", "chiShona"], "sd", ["si", "Sinhala", "සිංහල"], "sk", "sl",
  ["so", "Somali", "Soomaali"], ["st", "Southern Sotho", "Sesotho"], "es", ["su", "Sundanese", "Basa Sunda"], "sw", "sv", ["tg", "Tajik", "Тоҷикӣ"], "ta", ["tt", "Tatar", "Татар"], "te", "th", "tr",
  ["tk", "Turkmen", "Türkmen"], ["ug", "Uyghur", "ئۇيغۇرچە"], "uk", "ur", "uz", "vi", ["cy", "Welsh", "Cymraeg"], ["xh", "Xhosa", "isiXhosa"], ["yi", "Yiddish", "ייִדיש"], ["yo", "Yoruba", "Yorùbá"],
  ["zu", "Zulu", "isiZulu"],
];
// Languages the models can write, but not yet as well. Named here, because many browsers don't know their names.
const EARLY: typeof LIST = [
  ["skr", "Saraiki", "سرائیکی"], ["bal", "Balochi", "بلوچی"], ["ks", "Kashmiri", "کٲشُر"], ["ak", "Twi (Akan)", "Akan"], ["ay", "Aymara"], ["ace", "Acehnese"], ["awa", "Awadhi", "अवधी"], ["ba", "Bashkir", "Башҡорт"],
  ["ban", "Balinese"], ["bem", "Bemba", "Ichibemba"], ["bho", "Bhojpuri", "भोजपुरी"], ["bik", "Bikol"], ["bm", "Bambara", "Bamanakan"], ["bo", "Tibetan", "བོད་སྐད་"], ["br", "Breton", "Brezhoneg"], ["ce", "Chechen", "Нохчийн"],
  ["ckb", "Central Kurdish", "کوردیی ناوەندی"], ["co", "Corsican", "Corsu"], ["crh", "Crimean Tatar", "Qırımtatar"], ["cv", "Chuvash", "Чӑваш"], ["doi", "Dogri", "डोगरी"], ["dv", "Dhivehi", "ދިވެހި"], ["dz", "Dzongkha", "རྫོང་ཁ"],
  ["ee", "Ewe", "Eʋegbe"], ["ff", "Fula", "Pulaar"], ["fj", "Fijian"], ["fo", "Faroese", "Føroyskt"], ["fy", "Frisian", "Frysk"], ["gn", "Guarani"], ["haw", "Hawaiian", "ʻŌlelo Hawaiʻi"], ["hil", "Hiligaynon"], ["hmn", "Hmong"],
  ["ilo", "Ilocano"], ["kg", "Kongo"], ["kok", "Konkani", "कोंकणी"], ["lg", "Luganda"], ["ln", "Lingala", "Lingála"], ["lus", "Mizo"], ["mag", "Magahi", "मगही"], ["mai", "Maithili", "मैथिली"], ["min", "Minangkabau"],
  ["mni", "Manipuri (Meitei)", "মৈতৈলোন্"], ["nn", "Norwegian Nynorsk", "Norsk nynorsk"], ["nso", "Northern Sotho", "Sesotho sa Leboa"], ["oc", "Occitan"], ["om", "Oromo", "Oromoo"], ["os", "Ossetian", "Ирон"], ["pam", "Kapampangan"],
  ["pap", "Papiamento"], ["qu", "Quechua", "Runasimi"], ["rm", "Romansh", "Rumantsch"], ["rn", "Kirundi", "Ikirundi"], ["sa", "Sanskrit", "संस्कृतम्"], ["sah", "Yakut", "Саха тыла"], ["sat", "Santali", "ᱥᱟᱱᱛᱟᱲᱤ"], ["sc", "Sardinian", "Sardu"],
  ["scn", "Sicilian", "Sicilianu"], ["ss", "Swati", "siSwati"], ["ti", "Tigrinya", "ትግርኛ"], ["tn", "Tswana", "Setswana"], ["to", "Tongan"], ["tpi", "Tok Pisin"], ["ts", "Tsonga", "Xitsonga"], ["tum", "Tumbuka"], ["ty", "Tahitian"],
  ["war", "Waray"], ["wo", "Wolof"], ["yue", "Cantonese", "粵語"],
];
// As millions write them in chats: with English letters.
const ROMAN: Record<string, Language> = {
  ur: { name: "Roman Urdu", own: "Aap kaise hain?" }, hi: { name: "Roman Hindi", own: "Aap kaise hain?" }, skr: { name: "Roman Saraiki", own: "Tusan kiwen ho?", early: true },
  "pa-Arab": { name: "Roman Punjabi", own: "Tusi kiwen o?" }, ps: { name: "Roman Pashto", own: "Sanga ye?", early: true }, sd: { name: "Roman Sindhi", own: "Kiyan aahyo?", early: true },
};
// Countries where many people speak more than the one language their country suggests.
const ALSO: Record<string, string[]> = {
  PK: ["pa-Arab", "skr", "ps", "sd"], IN: ["bn", "mr", "te", "ta", "gu"], AF: ["ps", "fa", "uz"], NG: ["ha", "yo", "ig"], ZA: ["zu", "xh", "af"], CH: ["de", "fr", "it"], BE: ["nl", "fr", "de"], CA: ["fr"],
  ID: ["jv"], MY: ["zh-Hans", "ta"], PH: ["ceb", "ilo"], LK: ["si", "ta"], ES: ["ca", "gl", "eu"], IQ: ["ckb"], ET: ["om", "ti"], NP: ["mai", "bho"], KE: ["sw"], GH: ["ak", "ee"],
};
const codeOf = (entry: (typeof LIST)[number]) => (typeof entry === "string" ? entry : entry[0]);

const nameIn = (locale: string, code: string) => {
  try { return new Intl.DisplayNames([locale], { type: "language", fallback: "none" }).of(code) ?? ""; } catch { return ""; }
};

function language(code: string): Language {
  const entry = [...LIST, ...EARLY].find((l) => codeOf(l) === code), early = EARLY.some((l) => codeOf(l) === code);
  const theirs = nameIn(code, code.split("-")[0]), own = (typeof entry === "object" && entry[2]) || theirs.charAt(0).toLocaleUpperCase(code) + theirs.slice(1);
  const name = (typeof entry === "object" && entry[1]) || nameIn("en", code) || code;
  return { name, own: theirs === nameIn("en", code) && own === theirs ? "" : own, ...(early && { early }) };
}

let all: Language[] | null = null;
/** Every language to choose from, in English alphabetical order. */
export function languages(): Language[] {
  all ??= [...[...LIST, ...EARLY].map((l) => language(codeOf(l))), ...Object.values(ROMAN)].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return all;
}
const names = () => new Set(languages().map((l) => l.name));

function likelyCodes(country: string): string[] {
  const codes = ["en"];
  try { if (country) codes.push(new Intl.Locale(`und-${country}`).maximize().language ?? ""); } catch {}
  codes.push(...(ALSO[country] ?? []), ...navigator.languages.map((l) => l.split("-")[0]));
  const known = new Set([...LIST, ...EARLY].map(codeOf));
  return [...new Set(codes)].filter((c) => known.has(c));
}

/** The likely ones for this person, from their country and their browser's languages. English is always there. */
export function likelyLanguages(country: string): Language[] {
  const out: Language[] = [];
  for (const c of likelyCodes(country)) {
    out.push(language(c));
    if (ROMAN[c] && out.length < 3) out.push(ROMAN[c]);
  }
  return out.slice(0, 7);
}

/** Names of languages, each in its own letters, for showing that any of them can be spoken: the likely ones first. */
export function spokenNames(country: string): { own: string; lang: string }[] {
  const world = ["es", "ar", "hi", "fr", "pt", "bn", "ru", "ja", "tr", "de", "sw", "ko", "vi", "fa", "zh-Hans"];
  return [...new Set([...likelyCodes(country), ...world])].map((c) => ({ own: language(c).own || language(c).name, lang: c === "pa-Arab" ? "pnb" : c }));
}
