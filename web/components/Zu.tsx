"use client";

import { useEffect, useRef, type Ref } from "react";
import { ZU_SVG } from "./zu-svg";
import { still } from "@/lib/motion";

export type ZuMood = "idle" | "hello" | "thinking" | "done" | "failed" | "sleepy";
export type ZuRole = "host" | "professor" | "developer" | "artist" | "explorer" | "listener";

type ZuProps = {
  mood: ZuMood;
  role: ZuRole;
  /** Under a sheet, like the ghosts of a temporary chat. */
  sheet?: boolean;
  /** Blindfolded: in Safe mode he doesn't look at the chat. */
  blind?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
  /** When set, Zu can be tapped or activated with Enter/Space. */
  onActivate?: () => void;
  label?: string;
};

/** Puts something on Zu, or takes it off with a short farewell. */
function wear(host: HTMLElement | null, what: "sheet" | "blind", on: boolean) {
  const svg = host?.querySelector("svg");
  if (!svg) return;
  if (on) { svg.dataset[what] = "on"; return; }
  if (!svg.dataset[what]) return;
  svg.dataset[what] = "off";
  const gone = setTimeout(() => { delete svg.dataset[what]; }, still() ? 0 : 460);
  return () => clearTimeout(gone);
}

// Zu is one SVG whose animations are driven by CSS. We only switch its mood and role.
export function Zu({ mood, role, sheet = false, blind = false, className = "", ref, onActivate, label }: ZuProps) {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg) return;
    svg.dataset.mood = mood;
    svg.dataset.role = role;
  }, [mood, role]);

  useEffect(() => wear(host.current, "sheet", sheet), [sheet]);
  useEffect(() => wear(host.current, "blind", blind), [blind]);

  const interactive = Boolean(onActivate);

  return (
    <div
      aria-hidden={interactive ? undefined : true}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? label : undefined}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (onActivate && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onActivate(); }
      }}
      className={`${className} ${interactive ? "tappable" : ""}`}
      ref={(el) => {
        host.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
      }}
      dangerouslySetInnerHTML={{ __html: ZU_SVG }}
    />
  );
}
