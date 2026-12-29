"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import LivingLine from "./LivingLine";
import { IconCheck, IconClose, IconSend } from "./icons";
import { listen, saveVoiceLanguage, voiceLanguage, voiceLanguages, type Ear } from "@/lib/speech";
import type { LineTone, Sound } from "@/lib/line";
import { glassEdge } from "@/lib/glass";
import { setLight } from "@/lib/light";

const SILENCE: Sound = { level: 0, bands: [] };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type Props = {
  tone: LineTone;
  /** The heard text. send: true when it should go out at once. */
  onDone: (text: string, send: boolean) => void;
  onCancel: (problem?: string) => void;
  ref?: Ref<HTMLDivElement>;
};

/** Listening: TAIZU's glasses open into the wave of your voice, and the words appear as they are heard. */
export default function Voice({ tone, onDone, onCancel, ref }: Props) {
  const [sure, setSure] = useState("");
  const [maybe, setMaybe] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [lang, setLang] = useState(voiceLanguage);
  const [langs] = useState(voiceLanguages);
  const ear = useRef<Ear | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const said = useRef("");
  const send = useRef(false);
  const act = useRef({ onDone, onCancel });
  useEffect(() => { act.current = { onDone, onCancel }; });

  useEffect(() => {
    let gone = false;
    const before = said.current; // another language was chosen: keep what was heard so far
    try {
      ear.current = listen(
        lang,
        (a, b) => { const text = `${before} ${a}`.trim(); said.current = `${text} ${b}`.trim(); setSure(text); setMaybe(b); },
        (error) => {
          if (gone) return;
          const text = said.current;
          if (error === "not-allowed" || error === "service-not-allowed") act.current.onCancel("Allow the microphone in your browser to use voice typing.");
          else if (error && error !== "no-speech" && error !== "aborted" && !text) act.current.onCancel("Voice typing stopped. Please try again.");
          else if (text) act.current.onDone(text, send.current);
          else act.current.onCancel(send.current ? undefined : "TAIZU didn't hear anything. Tap the microphone and speak.");
        },
      );
    } catch { act.current.onCancel("Voice typing couldn't start. Please try again."); }
    return () => { gone = true; ear.current?.cancel(); };
  }, [lang]);

  useEffect(() => {
    setLight({ sound: () => ear.current?.sound() ?? SILENCE });
    const started = Date.now();
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") act.current.onCancel(); };
    window.addEventListener("keydown", key);
    return () => { clearInterval(tick); window.removeEventListener("keydown", key); setLight({ sound: null }); };
  }, []);

  useEffect(() => (card.current ? glassEdge(card.current, 26, 60, 12) : undefined), []);

  const finish = (now: boolean) => { send.current = now; if (said.current) onDone(said.current, now); else ear.current?.stop(); };

  return (
    <div className="voice glass" role="dialog" aria-label="Voice typing" ref={(el) => {
      card.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
    }}>
      <LivingLine className="voice-line" mood="listen" tone={tone} mark={120} sound={() => ear.current?.sound() ?? SILENCE} />
      <p className="voice-text" aria-live="polite">
        {sure || maybe ? <>{sure} <span>{maybe}</span></> : <span>Listening</span>}
      </p>
      <div className="voice-row">
        <button type="button" className="btn round" onClick={() => onCancel()} aria-label="Cancel" title="Cancel"><IconClose /></button>
        <span className="voice-time"><i /><span role="timer">{clock(seconds)}</span></span>
        <label className="voice-lang btn">
          <span className="sr-only">Language you will speak</span>
          <select value={lang} onChange={(e) => { saveVoiceLanguage(e.target.value); setLang(e.target.value); }}>
            {langs.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="btn round" onClick={() => finish(false)} aria-label="Use these words" title="Put the words in the chat bar" autoFocus><IconCheck /></button>
        <button type="button" className="ic send" onClick={() => finish(true)} aria-label="Send" title="Send" disabled={!sure && !maybe}><IconSend /></button>
      </div>
    </div>
  );
}
