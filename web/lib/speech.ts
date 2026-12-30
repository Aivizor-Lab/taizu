// Reads answers aloud with the voices of the device or the browser (free).

import { scriptOf } from "./script";

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

// Turns Markdown into plain sentences for reading aloud.
function plain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " (code) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// No device has a voice for these. The nearest one can read their letters and most of their words.
const NEAREST: Record<string, string[]> = { skr: ["ur"], pnb: ["ur"], sd: ["ur"], ks: ["ur"], ug: ["ar"], ckb: ["fa", "ar"], ps: ["fa", "ur"] };

// Reads text aloud. Prefers voices that run on the device, so the text stays on it. null: no voice can read these letters.
export function speak(text: string, onEnd: () => void): (() => void) | null {
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plain(text));
  const written = scriptOf(text).lang, lang = written ?? (navigator.language || "en-US").split("-")[0];
  const all = synth.getVoices(), of = (code: string) => all.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === code);
  const voices = [lang, ...(NEAREST[lang] ?? [])].map(of).find((v) => v.length) ?? [];
  if (written && all.length && !voices.length) return null;
  u.voice = voices.find((v) => v.localService) ?? voices[0] ?? null;
  u.lang = u.voice?.lang ?? lang;
  u.rate = 1.02;
  u.onend = onEnd;
  u.onerror = onEnd;
  synth.speak(u);
  return () => { synth.cancel(); onEnd(); };
}
