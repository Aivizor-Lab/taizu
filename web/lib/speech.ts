// Voice typing and read-aloud, using the browser's own speech features (free).

import type { Sound } from "./line";

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; onaudiostart: (() => void) | null; onspeechstart: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

export function canListen(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

// The browser has to be told which language it will hear. The last choice is remembered on this device.
const LANG_KEY = "taizu-voice-language";
const LANGS = ["en-US", "ur-PK", "hi-IN", "ar-SA", "bn-BD", "fa-IR", "id-ID", "tr-TR", "es-ES", "fr-FR", "de-DE", "pt-BR", "ru-RU", "zh-CN", "ja-JP", "ko-KR"];
export function voiceLanguage(): string {
  try { const saved = localStorage.getItem(LANG_KEY); if (saved) return saved; } catch {}
  const own = navigator.language || "en-US";
  return LANGS.includes(own) ? own : LANGS.find((l) => l.split("-")[0] === own.split("-")[0]) ?? own;
}
export function saveVoiceLanguage(lang: string) { try { localStorage.setItem(LANG_KEY, lang); } catch {} }
/** Languages to choose from, each by its own name. */
export function voiceLanguages(): [string, string][] {
  const now = voiceLanguage();
  return (LANGS.includes(now) ? LANGS : [now, ...LANGS]).map((l) => {
    let name = l;
    try { name = new Intl.DisplayNames([l], { type: "language" }).of(l.split("-")[0]) ?? l; } catch {}
    return [l, name.charAt(0).toLocaleUpperCase(l) + name.slice(1)];
  });
}

const BANDS = 32;
// A second look at the microphone, only to draw the wave. Phones allow one listener at a time, so not there.
const canHear = () => "userAgentData" in navigator && !/Android|Mobile/i.test(navigator.userAgent) && Boolean(navigator.mediaDevices?.getUserMedia);

/** How loud the voice is right now. Where the microphone can't be read, the wave moves with the words that are heard. */
function hearing() {
  let stream: MediaStream | null = null, audio: AudioContext | null = null, ear: AnalyserNode | null = null, closed = false;
  let heardAt = -1e9;
  const bands = new Float32Array(BANDS);
  let bins: Uint8Array<ArrayBuffer> | null = null;
  return {
    async open() {
      if (!canHear() || stream || closed) return;
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (closed) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        audio = new AudioContext();
        ear = audio.createAnalyser();
        ear.fftSize = 1024;
        ear.smoothingTimeConstant = 0.55;
        bins = new Uint8Array(ear.frequencyBinCount);
        audio.createMediaStreamSource(s).connect(ear); // never connected to the speakers, never recorded
      } catch {}
    },
    heard() { heardAt = performance.now(); },
    sound(): Sound {
      let level = 0;
      if (ear && bins && audio) {
        ear.getByteFrequencyData(bins);
        const hz = audio.sampleRate / ear.fftSize;
        for (let i = 0; i < BANDS; i++) {
          // Bands widen towards high notes, the way ears hear them: 90 Hz to 5 kHz.
          const from = Math.floor((90 * Math.pow(55, i / BANDS)) / hz), to = Math.max(from + 1, Math.floor((90 * Math.pow(55, (i + 1) / BANDS)) / hz));
          let sum = 0;
          for (let k = from; k < to; k++) sum += bins[k];
          bands[i] = Math.pow(Math.max(0, sum / (to - from) / 255 - 0.18) / 0.82, 1.15);
          level += bands[i];
        }
        level = Math.min(1, (level / BANDS) * 2.6);
      } else {
        const t = performance.now(), on = Math.max(0, 1 - (t - heardAt) / 900), s = t / 1000;
        level = 0.05 + on * (0.42 + 0.3 * Math.sin(s * 9.1) * Math.sin(s * 3.7));
        for (let i = 0; i < BANDS; i++) bands[i] = Math.max(0, level * (0.75 + 0.6 * Math.sin(s * (5 + i * 0.37) + i * 1.9)) * (1 - i / (BANDS * 1.25)));
      }
      return { level, bands };
    },
    close() {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
      audio?.close().catch(() => {});
      stream = null;
      ear = null;
    },
  };
}

export type Ear = { stop: () => void; cancel: () => void; sound: () => Sound };

/** Starts voice typing. onText gets the words that are sure, and the ones still being worked out. */
export function listen(lang: string, onText: (sure: string, maybe: string) => void, onEnd: (error?: string) => void): Ear {
  const w = window as unknown as Record<string, new () => Rec>;
  const R = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = new R(), mic = hearing();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = canHear(); // on phones each pause ends it: their version repeats words otherwise
  let sure = "", quiet = 0, over = false;
  const end = (error?: string) => {
    if (over) return;
    over = true;
    clearTimeout(quiet);
    mic.close();
    onEnd(error);
  };
  // After speech, a long silence means the person has finished.
  const wait = () => { clearTimeout(quiet); quiet = window.setTimeout(() => rec.stop(), 6000); };
  rec.onaudiostart = () => { mic.open(); };
  rec.onspeechstart = () => mic.heard();
  rec.onresult = (e) => {
    let maybe = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) sure += r[0].transcript;
      else maybe += r[0].transcript;
    }
    mic.heard();
    wait();
    if (!over) onText(sure.trim(), maybe.trim());
  };
  rec.onerror = (e) => end(e.error);
  rec.onend = () => end();
  rec.start();
  return { stop: () => rec.stop(), cancel: () => { over = true; clearTimeout(quiet); mic.close(); rec.abort(); }, sound: () => mic.sound() };
}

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

function guessLang(text: string): string {
  if (/[\u0600-\u06FF]/.test(text)) return "ur-PK";
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  return navigator.language || "en-US";
}

// Reads text aloud. Prefers voices that run on the device, so the text stays on it.
export function speak(text: string, onEnd: () => void): () => void {
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = guessLang(text);
  const base = u.lang.split("-")[0];
  const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(base));
  u.voice = voices.find((v) => v.localService) ?? voices[0] ?? null;
  u.rate = 1.02;
  u.onend = onEnd;
  u.onerror = onEnd;
  synth.speak(u);
  return () => { synth.cancel(); onEnd(); };
}
