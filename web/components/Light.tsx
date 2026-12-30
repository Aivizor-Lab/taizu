"use client";

import { useEffect, useRef } from "react";
import { mountLight, setLight } from "@/lib/light";

// The canvas behind every page. The soft CSS light under it shows until it runs, or if it can't.
export default function Light() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (canvas.current ? mountLight(canvas.current) : undefined), []);
  return <canvas ref={canvas} className="light" aria-hidden="true" />;
}

// For reading pages: the quiet version. The app page sets its own light.
export function QuietLight() {
  useEffect(() => setLight({ hero: null, seat: null, section: "chat", calm: 0.55, busy: false }, true), []);
  return null;
}
