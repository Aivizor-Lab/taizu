"use client";

import { useEffect, useRef, type Ref } from "react";
import { LineEngine, type LineMood, type LineTone, type Sound } from "@/lib/line";
import { Logo } from "./Logo";

type Props = {
  mood?: LineMood;
  tone?: LineTone;
  /** Read on every frame while listening. */
  sound?: () => Sound;
  /** The pointer can pluck the line. */
  interactive?: boolean;
  /** Width of the glasses in pixels, when the box is wider than the mark (voice). */
  mark?: number;
  weight?: number;
  className?: string;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

// TAIZU's mark, alive. Until the canvas is running (or when the visitor prefers no motion) the plain mark is shown.
export default function LivingLine({ mood = "rest", tone = "chat", sound, interactive = false, mark, weight = 7, className = "", label, ref }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<LineEngine | null>(null);
  const hear = useRef(sound);

  useEffect(() => { hear.current = sound; }, [sound]);

  useEffect(() => {
    const box = host.current, c = canvas.current;
    if (!box || !c || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const e = new LineEngine(c, {
      markWidth: mark ?? box.clientWidth,
      weight,
      interactive,
      sound: () => hear.current?.() ?? { level: 0, bands: [] },
    });
    engine.current = e;
    box.dataset.live = "1";
    return () => { e.stop(); engine.current = null; delete box.dataset.live; };
  }, [mark, weight, interactive]);

  useEffect(() => { engine.current?.set(mood, tone); }, [mood, tone, mark, weight, interactive]);

  return (
    <div
      ref={(el) => {
        host.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
      }}
      className={`line ${className}`}
      data-tone={tone}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Logo className="line-still" weight={weight} glow={false} style={mark ? { width: mark } : undefined} aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
