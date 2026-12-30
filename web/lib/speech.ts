// Reads answers aloud. TAIZU's server sends a natural voice with the accent of the answer's language; if it can't, the
// voice of the device reads, or goes on where the other one stopped.

import { aloud } from "./api";
import { scriptOf } from "./script";

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Markdown as sentences for the ear: no marks, addresses, code or emoji, and every line ends with a pause. */
export function plain(md: string): string {
  const { lang } = scriptOf(md), stop = lang === "hi" ? "।" : ["ur", "skr", "pnb"].includes(lang ?? "") ? "۔" : ".";
  return md
    .replace(/```[\s\S]*?(?:```|$)/g, "\n")
    .replace(/【[^】]*】|\[\d{1,2}(?:\s*,\s*\d{1,2})*\](?!\()/g, "") // numbers of sources
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/(?:www\.)?([^\s/)]+)\S*/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u20E3]\u200D?/gu, "")
    .split("\n")
    .filter((l) => !/^[\s|:*_-]*$/.test(l)) // empty lines, rulers, and the line under a table's head
    .map((l) => {
      let s = l.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+•]\s+)+/, "").replace(/^\s*(\d{1,2})[.)]\s+/, "$1, ");
      if (/^\s*\|/.test(s)) s = s.split("|").map((c) => c.trim()).filter((c) => /[\p{L}\p{N}]/u.test(c)).join(", ");
      s = s.replace(/[*`~|$\\]+/g, "").replace(/(^|\s)_+|_+(?=\s|$)/g, "$1").replace(/\s+([.,!?;:۔،؟])/g, "$1").replace(/\s+/g, " ").trim();
      return s && /[\p{L}\p{N}")\]”]$/u.test(s) ? s + stop : s;
    })
    .filter((s) => /[\p{L}\p{N}]/u.test(s))
    .join("\n");
}

const FIRST = 180, NEXT = 450, LONGEST = 850; // letters: a short start is heard sooner, and what isn't heard isn't made

/** Whole sentences together, up to a length. */
export function pieces(text: string): string[] {
  const out: string[] = [];
  const sentences = text.replace(/([.!?۔؟।…]+["'”»)]*)\s+/g, "$1\n").replace(/([。！？])/g, "$1\n").split("\n").map((s) => s.trim()).filter(Boolean);
  let now = "";
  const put = (s: string) => { if (s) out.push(s); };
  for (let s of sentences) {
    while (s.length > LONGEST) {
      const cut = Math.max(s.lastIndexOf(",", NEXT), s.lastIndexOf("،", NEXT), s.lastIndexOf(" ", NEXT));
      put(now);
      now = "";
      put(s.slice(0, cut > 0 ? cut + 1 : NEXT).trim());
      s = s.slice(cut > 0 ? cut + 1 : NEXT).trim();
    }
    if (now && now.length + s.length > (out.length ? NEXT : FIRST)) { put(now); now = s; }
    else now = now ? `${now} ${s}` : s;
  }
  put(now);
  return out;
}

// No device has a voice for these. The nearest one can read their letters and most of their words.
const NEAREST: Record<string, string[]> = { skr: ["ur"], pnb: ["ur"], sd: ["ur"], ks: ["ur"], ug: ["ar"], ckb: ["fa", "ar"], ps: ["fa", "ur"] };
const NICE = /natural|neural|premium|enhanced|siri|google/i;

/** The voice of the device. false: it has none that can read these letters. */
function device(parts: string[], onEnd: () => void): boolean {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  const written = scriptOf(parts.join(" ")).lang, lang = written ?? (navigator.language || "en-US").split("-")[0];
  const all = synth.getVoices(), of = (code: string) => all.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === code);
  const voices = [lang, ...(NEAREST[lang] ?? [])].map(of).find((v) => v.length) ?? [];
  if (written && all.length && !voices.length) return false;
  // One that runs on the device comes first, so the text stays on it. Among those, the most natural one.
  const rank = (v: SpeechSynthesisVoice) => (v.localService ? 2 : 0) + (NICE.test(v.name) ? 1 : 0);
  const voice = [...voices].sort((a, b) => rank(b) - rank(a))[0] ?? null;
  parts.forEach((part, i) => { // piece by piece, because some browsers break off a long text
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice?.lang ?? lang;
    if (i === parts.length - 1) u.onend = onEnd;
    u.onerror = (e) => { if (e.error !== "canceled" && e.error !== "interrupted") onEnd(); };
    synth.speak(u);
  });
  return true;
}

// The last few answers that were read, so hearing one again costs nothing. Only in memory.
const heard = new Map<string, Blob[]>();
const KEEP = 4;
const SILENCE = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==";

type Options = {
  safe: boolean;
  language: string; // the answer language they chose, or ""
  onStart: () => void; // the first words can be heard
  onEnd: () => void;
  onNotice: (text: string) => void;
};

/** Reads text aloud. Must be called from a tap: browsers only allow sound then. Returns a function that stops it. */
export function speak(text: string, o: Options): () => void {
  const parts = pieces(plain(text)), key = `${o.safe}${text}`, sample = parts.join(" ").slice(0, 850);
  const got = heard.get(key) ?? [], ctrl = new AbortController(), player = new Audio(SILENCE);
  const waiting: Promise<Blob>[] = [];
  let over = false, address = "", cut: () => void = () => {};
  const end = () => {
    if (over) return;
    over = true;
    ctrl.abort();
    player.pause();
    cut();
    if (address) URL.revokeObjectURL(address);
    if (canSpeak()) window.speechSynthesis.cancel();
    o.onEnd();
  };
  // The sound arrives after the tap. Both players are started now, silently, so they may go on later.
  player.play().catch(() => {});
  if (canSpeak()) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance("")); }

  const piece = (i: number) => (waiting[i] ??= got[i] ? Promise.resolve(got[i]) : aloud({ text: parts[i], sample, safe: o.safe, language: o.language || undefined }, ctrl.signal));
  const play = (sound: Blob) => new Promise<void>((done, no) => {
    if (address) URL.revokeObjectURL(address);
    address = URL.createObjectURL(sound);
    cut = done;
    player.onended = () => done();
    player.onerror = () => no(new Error("sound"));
    player.src = address;
    player.play().then(o.onStart, no);
  });

  (async () => {
    for (let i = 0; i < parts.length && !over; i++) {
      try {
        got[i] = await piece(i);
        if (over) return;
        if (i + 1 < parts.length) piece(i + 1).catch(() => {}); // on its way while this one is heard
        await play(got[i]);
      } catch (e) {
        if (over) return;
        if (e instanceof Error && /today/.test(e.message)) o.onNotice(e.message);
        o.onStart();
        let reads = false;
        try { reads = device(parts.slice(i), end); } catch {}
        if (!reads) { o.onNotice("There is no voice for this language right now."); end(); }
        return;
      }
    }
    if (parts.length && got.filter(Boolean).length === parts.length) {
      heard.delete(key);
      heard.set(key, got);
      if (heard.size > KEEP) heard.delete(heard.keys().next().value!);
    }
    end();
  })();
  return end;
}
