// Voice notes. Nobody chooses a language: the recording goes to TAIZU's server, where a speech model hears which one it is.

import { askOnce, country, placeName } from "./api";
import type { Sound } from "./line";

export const LONGEST = 120; // seconds

export function canRecord(): boolean {
  return typeof window !== "undefined" && "MediaRecorder" in window && Boolean(navigator.mediaDevices?.getUserMedia);
}

const BANDS = 32;
const QUIET = 0.004; // a room without a voice, or a microphone that is switched off

/** How loud the voice is right now, for the wave. */
function wave(stream: MediaStream) {
  const bands = new Float32Array(BANDS), started = performance.now();
  let audio: AudioContext | null = null, ear: AnalyserNode | null = null, loudest = 0;
  let bins = new Uint8Array(0), shape = new Float32Array(0);
  try {
    audio = new AudioContext();
    audio.resume().catch(() => {});
    ear = audio.createAnalyser();
    ear.fftSize = 1024;
    ear.smoothingTimeConstant = 0.55;
    bins = new Uint8Array(ear.frequencyBinCount);
    shape = new Float32Array(ear.fftSize);
    audio.createMediaStreamSource(stream).connect(ear); // never connected to the speakers
  } catch { ear = null; }
  // Listens for a voice even while the wave isn't drawn.
  const check = setInterval(() => {
    if (!ear || audio?.state !== "running") return;
    ear.getFloatTimeDomainData(shape);
    loudest = Math.max(loudest, Math.sqrt(shape.reduce((sum, x) => sum + x * x, 0) / shape.length));
  }, 100);
  return {
    sound(): Sound {
      let level = 0;
      if (ear && audio?.state === "running") {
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
        // The loudness can't be read here: a calm wave shows that TAIZU is listening.
        const s = (performance.now() - started) / 1000;
        level = 0.22 + 0.1 * Math.sin(s * 2.1);
        for (let i = 0; i < BANDS; i++) bands[i] = Math.max(0, level * (0.75 + 0.6 * Math.sin(s * (5 + i * 0.37) + i * 1.9)) * (1 - i / (BANDS * 1.25)));
      }
      return { level, bands };
    },
    /** True only when the microphone was really heard and nobody spoke. */
    silent: () => audio?.state === "running" && loudest < QUIET,
    close() { clearInterval(check); audio?.close().catch(() => {}); },
  };
}

export type Recording = {
  sound: () => Sound;
  /** Ends it. null when nobody spoke. */
  stop: () => Promise<Blob | null>;
  cancel: () => void;
};

/** Starts recording. Throws when the person or the browser doesn't allow the microphone. */
export async function record(onCut: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
  const mic = wave(stream), parts: Blob[] = [];
  const close = () => { mic.close(); stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); };
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32_000 }); // plenty for speech, and small enough for a weak connection
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.start(1000);
  } catch (e) { close(); throw e; }
  stream.getTracks().forEach((t) => { t.onended = onCut; }); // unplugged, or taken by a phone call
  return {
    sound: mic.sound,
    stop: () => new Promise((done) => {
      const end = () => {
        const heard = parts.length > 0 && !mic.silent();
        close();
        done(heard ? new Blob(parts, { type: rec.mimeType.split(";")[0] }) : null);
      };
      if (rec.state === "inactive") { end(); return; }
      rec.onstop = end;
      rec.stop();
    }),
    cancel: () => { rec.ondataavailable = null; if (rec.state !== "inactive") rec.stop(); close(); },
  };
}

const base64 = (b: Blob) => new Promise<string>((done, no) => {
  const f = new FileReader();
  f.onload = () => done(String(f.result).split(",")[1] ?? "");
  f.onerror = () => no(f.error);
  f.readAsDataURL(b);
});

export type Heard = { text: string; language?: string };

/** The recording as text, in the language it was spoken in. before: the user's last message, so their words come the way they write. */
export async function writeDown(note: Blob, safe: boolean, before: string, signal?: AbortSignal): Promise<Heard> {
  const code = await country();
  const out = await askOnce<{ text: string; language: string | null }>("/voice", {
    audio: await base64(note), kind: note.type, safe, before: before.slice(-600), country: code || undefined, place: placeName(code) || undefined,
  }, signal);
  return { text: out.text.trim(), language: out.language ?? undefined };
}
