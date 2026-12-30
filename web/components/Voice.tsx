"use client";

import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import LivingLine from "./LivingLine";
import { IconCheck, IconClose, IconRedo, IconSend } from "./icons";
import { LONGEST, record, writeDown, type Recording } from "@/lib/voice";
import { country } from "@/lib/api";
import { spokenNames } from "@/lib/answer-language";
import type { LineTone, Sound } from "@/lib/line";
import { glassEdge } from "@/lib/glass";
import { setLight } from "@/lib/light";
import { still } from "@/lib/motion";

const SILENCE: Sound = { level: 0, bands: [] };
const NOTHING = "TAIZU didn't hear anything. Tap the microphone and speak.";
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function refused(e: unknown): string {
  const why = e instanceof DOMException ? e.name : "";
  if (why === "NotAllowedError" || why === "SecurityError") return "Allow the microphone in your browser to send a voice note.";
  if (why === "NotFoundError") return "TAIZU found no microphone on this device.";
  if (why === "NotReadableError") return "Another app is using the microphone. Close it and try again.";
  return "The microphone couldn't start. Please try again.";
}

type Props = {
  tone: LineTone;
  safe: boolean;
  /** The user's last words in this chat: a voice note is written down the way they write. */
  before: string;
  /** The words, whether they should go out at once, and the language they were spoken in. */
  onDone: (text: string, send: boolean, language?: string) => void;
  onCancel: (problem?: string) => void;
  ref?: Ref<HTMLDivElement>;
};

/** A voice note: TAIZU's glasses open into the wave of your voice. Nobody chooses a language, TAIZU hears which one it is. */
export default function Voice({ tone, safe, before, onDone, onCancel, ref }: Props) {
  const [phase, setPhase] = useState<"opening" | "hearing" | "writing" | "failed">("opening");
  const [problem, setProblem] = useState("");
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Recording | null>(null);
  const note = useRef<Blob | null>(null);
  const send = useRef(false);
  const job = useRef<AbortController | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const take = useRef<HTMLButtonElement>(null);
  const act = useRef({ safe, before, onDone, onCancel });
  useEffect(() => { act.current = { safe, before, onDone, onCancel }; });

  // The recording stays here until it is written down, so nothing has to be said twice.
  const write = useCallback(async () => {
    if (!note.current) return;
    setPhase("writing");
    const ctrl = job.current = new AbortController();
    try {
      const heard = await writeDown(note.current, act.current.safe, act.current.before, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (heard.text) act.current.onDone(heard.text, send.current, heard.language);
      else act.current.onCancel(NOTHING);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setProblem(e instanceof Error ? e.message : "TAIZU couldn't write that down.");
      setPhase("failed");
    }
  }, []);

  const finish = useCallback(async (now: boolean) => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    send.current = now;
    setPhase("writing");
    note.current = await r.stop();
    if (note.current) write();
    else act.current.onCancel(NOTHING);
  }, [write]);

  useEffect(() => {
    let gone = false;
    record(() => finish(false))
      .then((r) => { if (gone) r.cancel(); else { rec.current = r; setPhase("hearing"); } })
      .catch((e) => { if (!gone) act.current.onCancel(refused(e)); });
    return () => { gone = true; rec.current?.cancel(); rec.current = null; job.current?.abort(); };
  }, [finish]);

  useEffect(() => {
    if (phase !== "hearing") return;
    const started = Date.now();
    const tick = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= LONGEST) finish(false);
    }, 250);
    return () => clearInterval(tick);
  }, [phase, finish]);

  useEffect(() => {
    setLight({ sound: () => rec.current?.sound() ?? SILENCE });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") act.current.onCancel(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); setLight({ sound: null }); };
  }, []);

  useEffect(() => (card.current ? glassEdge(card.current, 26, 60, 12) : undefined), []);
  useEffect(() => { if (phase === "hearing") take.current?.focus({ preventScroll: true }); }, [phase]); // Enter takes the words

  const live = phase === "opening" || phase === "hearing", left = LONGEST - seconds;
  return (
    <div className={`voice glass ${phase}`} role="dialog" aria-label="Voice note" ref={(el) => {
      card.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
    }}>
      <LivingLine className="voice-line" mood={live ? "listen" : "think"} tone={tone} mark={120} sound={() => rec.current?.sound() ?? SILENCE} />
      <div className="voice-text">
        <p aria-live="polite">
          {phase === "failed" ? problem : phase === "writing" ? <span className="shimmer">Writing it down</span> : "Speak in any language"}
        </p>
        {live && <AnyLanguage />}
      </div>
      <div className="voice-row">
        <button type="button" className="btn round" onClick={() => onCancel()} aria-label="Cancel" title="Cancel"><IconClose /></button>
        <span className={`voice-time ${phase === "hearing" ? "" : "off"} ${left <= 10 ? "last" : ""}`}><i /><span role="timer">{left <= 10 && live ? `${left} s left` : clock(seconds)}</span></span>
        {phase === "failed" ? (
          <button type="button" className="btn" onClick={write} autoFocus><IconRedo />Try again</button>
        ) : (
          <>
            <button type="button" ref={take} className="btn round" onClick={() => finish(false)} aria-label="Use these words" title="Put the words in the chat bar" disabled={phase !== "hearing"}><IconCheck /></button>
            <button type="button" className="ic send" onClick={() => finish(true)} aria-label="Send" title="Send" disabled={phase !== "hearing"}><IconSend /></button>
          </>
        )}
      </div>
    </div>
  );
}

/** One language after another, each in its own letters. */
function AnyLanguage() {
  const [names, setNames] = useState<{ own: string; lang: string }[]>([]);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (still()) return;
    let gone = false, tick = 0;
    country().then((c) => { if (!gone) { setNames(spokenNames(c)); tick = window.setInterval(() => setAt((n) => n + 1), 1500); } });
    return () => { gone = true; clearInterval(tick); };
  }, []);
  const name = names[at % names.length];
  return <span className="voice-names" aria-hidden="true">{name && <b key={at} lang={name.lang} dir="auto">{name.own}</b>}</span>;
}
