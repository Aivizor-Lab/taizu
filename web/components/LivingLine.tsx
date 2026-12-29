"use client";

import { useEffect, useRef } from "react";
import { runLine, type LineMood, type LineTone, type Sound } from "@/lib/line";
import { still } from "@/lib/lens";
import { Logo } from "./Logo";

const SILENCE: Sound = { level: 0, bands: [] };

type Props = {
  mood: LineMood;
  tone: LineTone;
  /** Width of the glasses in pixels. The box around them leaves room to swing and to open. */
  mark: number;
  weight?: number;
  /** Read on every frame while listening. */
  sound?: () => Sound;
  className?: string;
};

// TAIZU's mark, alive. Visitors who prefer no motion see the plain mark.
export default function LivingLine({ mood, tone, mark, weight = 7, sound, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hear = useRef(sound);
  useEffect(() => { hear.current = sound; }, [sound]);

  useEffect(() => {
    if (!canvas.current || !box.current || still()) return;
    box.current.dataset.live = "1";
    return runLine(canvas.current, { mark, weight, mood, tone, sound: () => hear.current?.() ?? SILENCE });
  }, [mark, weight, mood, tone]);

  return (
    <div ref={box} className={`line ${className}`} aria-hidden="true">
      <Logo className="line-still" weight={weight} glow={false} style={{ width: mark }} />
      <canvas ref={canvas} />
    </div>
  );
}
