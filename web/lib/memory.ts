// TAIZU marks something to remember as <memory>…</memory> at the end of an answer. Never shown in the chat.
export function splitMemory(raw: string): { text: string; fact?: string } {
  // The closing tag is optional: smaller models sometimes leave it out.
  const m = /<memory>([\s\S]*?)(?:<\/memory>|$)/i.exec(raw);
  let text = raw.replace(/<memory>[\s\S]*?(?:<\/memory>|$)/gi, "").replace(/<\/memory>/gi, "");
  text = text.replace(/<(?:m(?:e(?:m(?:o(?:r(?:y)?)?)?)?)?)?$/i, "");
  const fact = clean(m?.[1] ?? "");
  return { text: text.trimEnd(), fact: fact || undefined };
}

const clean = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 300);

// "Remember that…" in English or Roman Urdu/Urdu/Hindi.
const ASKED = /\b(?:please\s+)?remember\s+(?:that|this|my|me|i|i'm)\b|\b(?:yaad|yad)\s+rakh(?:na|o|lo|en|ein|iye|iyega)?\b|یاد\s*رکھ|याद\s*रख/i;
// Plain statements about the person: name, likes, work or study.
const ABOUT_ME = /\bmy name is\b|\bcall me\b|\b(?:mera|mra|mery|mere)\s+na+m\b|میرا\s*نا[مں]|می[ݙڈ]ا\s*ناں|زما\s*نوم|منهنجو\s*نالو|मेरा\s*नाम|\b(?:meda|mera)\s+naa?n\b|\bi (?:really )?(?:like|love|prefer)\b|\b(?:mujhe|mjhe|mujhy|mjhy)\b.{1,60}\b(?:pasand|psnd|acha lagta|acha lgta)\b|\bi (?:work|study) (?:as|at|in|for)\b|\bi(?:'m| am) an? [\w -]{0,30}\b(?:student|engineer|developer|designer|teacher|artist|writer|manager|founder)\b/i;
const QUESTION = /\?|؟|^\s*(?:what|who|when|where|why|how|do|does|did|can|could|is|are|kya|kia|kaise|kon|kaun)\b/i;
const SECRET = /\b(?:password|passcode|pin|otp|cvv|cnic|passport|iban|api key|card number|account number)\b|\d{9,}/i;
const PRIVATE = /\b(?:health|disease|illness|diagnos\w*|depress\w*|anxiety|pregnan\w*|medicine|cancer|diabet\w*|hiv|religio\w*|muslim|christian|hindu|jew\w*|shia|sunni|vote|voting|political|party|gay|lesbian|bisexual|trans|sex\w*)\b/i;

// Used when the model didn't mark anything: keeps the user's own words for clear cases, so memory doesn't depend on the model.
export function factFromUser(message: string): string | undefined {
  const text = clean(message);
  if (text.length < 6 || text.length > 260 || SECRET.test(text)) return undefined;
  const asked = ASKED.test(text);
  if (!asked && (QUESTION.test(text) || PRIVATE.test(text) || !ABOUT_ME.test(text))) return undefined;
  if (asked && /\?|؟|^\s*(?:do|did|can) you remember\b/i.test(text)) return undefined;
  return clean(`The user said: "${text}"`);
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function alreadyKnown(fact: string, known: string[]): boolean {
  return known.some((k) => key(k) === key(fact));
}
