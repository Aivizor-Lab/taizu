"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Glide from "./Glide";
import LanguagePicker from "./LanguagePicker";
import { IconBack, IconBest, IconCheck, IconFast, IconLanguage, IconNext, IconShield } from "./icons";
import { SOFT, SPRING, still } from "@/lib/motion";

export type Mode = "best" | "fast" | "safe";
const MODES: [Mode, string, string, () => React.ReactNode][] = [
  ["best", "Best", "The strongest model for each question", IconBest],
  ["fast", "Fast", "Answers from the quickest models", IconFast],
  ["safe", "Safe mode", "Only providers that don't train on chats", IconShield],
];

type Props = {
  mode: Mode;
  language: string;
  onMode: (m: Mode) => void;
  onLanguage: (name: string) => void;
  onClose: () => void;
  /** Called when the sheet has gone back into its button. */
  onGone: () => void;
  /** Set to false to send it back. */
  open: boolean;
};

/** The model button grows into a sheet of glass: how TAIZU answers, and in which language. */
export default function ModeSheet({ mode, language, onMode, onLanguage, onClose, onGone, open }: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const [page, setPage] = useState<"modes" | "languages">("modes");

  // The glass starts where the button is and is pulled up like a drop: its top bulges, passes its place and settles.
  useLayoutEffect(() => {
    const s = sheet.current!, p = pane.current!, now = s.offsetHeight;
    const from = height.current ? now - height.current : now - BUTTON;
    const first = !height.current;
    height.current = now;
    if (still() || !from) return;
    p.animate([{ top: `${from}px` }, { top: "0px" }], { duration: first ? 760 : 520, easing: first ? SPRING : SOFT });
    if (first) p.animate([{ borderRadius: "20px" }, { borderRadius: "48% 48% 24px 24px / 64px 64px 24px 24px", offset: 0.3 }, { borderRadius: "28px" }], { duration: 620, easing: "ease-out" });
  }, [page]);

  const gone = useRef(onGone);
  useEffect(() => { gone.current = onGone; });
  useEffect(() => {
    if (open) return;
    const p = pane.current!, s = sheet.current!;
    if (still()) { gone.current(); return; }
    s.classList.add("closing");
    const a = p.animate([{ top: getComputedStyle(p).top, borderRadius: "28px" }, { top: `${s.offsetHeight - BUTTON}px`, borderRadius: "20px" }], { duration: 300, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
    a.onfinish = () => gone.current();
    return () => { a.cancel(); s.classList.remove("closing"); };
  }, [open]);

  // Keyboard users go into the sheet and, when it is gone, back to its button. A click anywhere else closes it.
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const s = sheet.current!, button = document.activeElement as HTMLElement | null;
    const outside = (e: Event) => { if (!(e.target as Element).closest?.(".sheet, .model-btn")) close.current(); };
    document.addEventListener("pointerdown", outside);
    s.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      if (s.contains(document.activeElement) || document.activeElement === document.body) button?.focus({ preventScroll: true });
    };
  }, []);

  // Pulling the handle down puts the sheet away.
  const pull = useRef<{ y: number; id: number } | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => { pull.current = { y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e: PointerEvent) => { if (pull.current) sheet.current!.style.setProperty("--pull", `${Math.max(0, e.clientY - pull.current.y)}px`); };
  const onUp = (e: PointerEvent) => {
    if (!pull.current) return;
    const far = e.clientY - pull.current.y > 56;
    pull.current = null;
    sheet.current!.style.removeProperty("--pull");
    if (far) onClose();
  };

  return (
    <div className="sheet" ref={sheet} role="dialog" aria-label="How TAIZU answers">
      <div className="sheet-pane glass" ref={pane} aria-hidden="true"><i /></div>
      <div className="sheet-grip" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden="true"><i /></div>
      {page === "modes" ? (
        <div className="sheet-page" key="modes">
          <Glide on={mode} className="mode-menu" role="radiogroup" aria-label="Mode">
            {MODES.map(([v, title, note, Icon], i) => (
              <button key={v} role="radio" aria-checked={mode === v} data-mode={v} style={{ "--n": 3 - i } as CSSProperties} onClick={() => onMode(v)}>
                <i className="mode-icon"><Icon /></i>
                <span><b>{title}</b><small>{note}</small></span>
                {mode === v && <IconCheck />}
              </button>
            ))}
          </Glide>
          <button className="sheet-row" style={{ "--n": 0 } as CSSProperties} onClick={() => setPage("languages")}>
            <IconLanguage /><span><small>Answer language</small><b>{language || "Automatic"}</b></span><IconNext />
          </button>
        </div>
      ) : (
        <div className="sheet-page side" key="languages">
          <button className="sheet-back" onClick={() => setPage("modes")}><IconBack />Answer language</button>
          <LanguagePicker value={language} onPick={(name) => { onLanguage(name); setPage("modes"); }} />
        </div>
      )}
    </div>
  );
}
const BUTTON = 54; // height of the model button it grows from
