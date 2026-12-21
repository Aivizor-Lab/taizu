"use client";

import { useEffect, useRef, type Ref } from "react";
import { ZU_SVG } from "./zu-svg";

export type ZuMood = "idle" | "hello" | "thinking" | "done" | "failed" | "sleepy";
export type ZuRole = "host" | "professor" | "developer" | "artist" | "explorer" | "listener";

type ZuProps = {
  mood: ZuMood;
  role: ZuRole;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

// Zu is one SVG whose animations are driven by CSS. We only switch its mood and role.
export function Zu({ mood, role, className = "", ref }: ZuProps) {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg) return;
    svg.dataset.mood = mood;
    svg.dataset.role = role;
  }, [mood, role]);

  return (
    <div
      aria-hidden="true"
      className={className}
      ref={(el) => {
        host.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
      }}
      dangerouslySetInnerHTML={{ __html: ZU_SVG }}
    />
  );
}
