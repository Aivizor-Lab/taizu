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

export type Language = { name: string; own: string };

// Languages the models can write well enough. A second value is our own name for it.
const LIST: (string | [string, string])[] = [
  "af", "sq", "am", "ar", "hy", "as", "az", "eu", "be", "bn", "bs", "bg", "my", "ca", "ceb", ["zh-Hans", "Chinese (Simplified)"], ["zh-Hant", "Chinese (Traditional)"],
  "hr", "cs", "da", "nl", "en", "eo", "et", "fil", "fi", "fr", "gl", "ka", "de", "el", "gu", "ht", "ha", "he", "hi", "hu", "is", "ig", "id", "ga", "it", "ja", "jv", "kn", "kk",
  "km", "rw", "ko", "ku", "ky", "lo", "la", "lv", "lt", "lb", "mk", "mg", "ms", "ml", "mt", "mi", "mr", "mn", "ne", ["nb", "Norwegian"], "ny", "or", "ps", "fa", "pl", "pt",
  ["pa", "Punjabi (Gurmukhi)"], ["pa-Arab", "Punjabi (Shahmukhi)"], "ro", "ru", "sm", "gd", "sr", "sn", "sd", "si", "sk", "sl", "so", "st", "es", "su", "sw", "sv", "tg", "ta", "tt", "te", "th",
  "tr", "tk", "ug", "uk", "ur", "uz", "vi", "cy", "xh", "yi", "yo", "zu",
];
// Urdu and Hindi as millions write them in chats: with English letters.
const ROMAN: Record<string, Language> = { ur: { name: "Roman Urdu", own: "Aap kaise hain?" }, hi: { name: "Roman Hindi", own: "Aap kaise hain?" } };

const nameIn = (locale: string, code: string) => {
  try { return new Intl.DisplayNames([locale], { type: "language", fallback: "none" }).of(code) ?? ""; } catch { return ""; }
};

function language(code: string): Language {
  const entry = LIST.find((l) => (typeof l === "string" ? l : l[0]) === code);
  const own = nameIn(code, code.split("-")[0]);
  return { name: (typeof entry === "object" && entry[1]) || nameIn("en", code) || code, own: own.charAt(0).toLocaleUpperCase(code) + own.slice(1) };
}

let all: Language[] | null = null;
/** Every language to choose from, in English alphabetical order. */
export function languages(): Language[] {
  all ??= [...LIST.map((l) => language(typeof l === "string" ? l : l[0])), ...Object.values(ROMAN)].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return all;
}
const names = () => new Set(languages().map((l) => l.name));

/** The likely ones for this person, from their country and their browser's languages. English is always there. */
export function likelyLanguages(country: string): Language[] {
  const codes = ["en"];
  try { if (country) codes.push(new Intl.Locale(`und-${country}`).maximize().language ?? ""); } catch {}
  codes.push(...navigator.languages.map((l) => l.split("-")[0]));
  const out: Language[] = [];
  for (const c of new Set(codes)) {
    if (!LIST.includes(c)) continue;
    out.push(language(c));
    if (ROMAN[c]) out.push(ROMAN[c]);
  }
  return out.slice(0, 5);
}
