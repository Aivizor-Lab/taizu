// Voice typing and read-aloud, using the browser's own speech features (free).

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
};

export function canListen(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

// Starts voice typing. onText gets the full text heard so far. Returns a stop function.
export function listen(onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void): () => void {
  const w = window as unknown as Record<string, new () => Rec>;
  const R = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = new R();
  rec.lang = navigator.language || "en-US";
  rec.interimResults = true;
  rec.continuous = false;
  let finalText = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    onText((finalText + interim).trim(), !interim);
  };
  rec.onerror = (e) => onEnd(e.error);
  rec.onend = () => onEnd();
  rec.start();
  return () => rec.stop();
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
