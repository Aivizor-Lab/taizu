"use client";

import { useEffect, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Glide from "./Glide";
import { IconMoon, IconSun, IconSystem } from "./icons";
import { lens } from "@/lib/lens";
import { setLight } from "@/lib/light";
import { readTheme, saveTheme, subscribeTheme, THEME_SCRIPT, watchTheme, type Theme } from "@/lib/theme";

// Sets the colours before the first paint. The type differs in the browser because React never runs scripts it renders there.
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

export function ThemeWatcher() {
  useEffect(watchTheme, []);
  return null;
}

const OPTIONS = [["system", "System", IconSystem], ["light", "Light", IconSun], ["dark", "Dark", IconMoon]] as const;

// The other look opens inside a drop of glass, from the button that was tapped.
function pick(theme: Theme, from: Element) {
  const look = document.documentElement.dataset.theme;
  const next = theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
  if (next === look) { saveTheme(theme); return; }
  lens(() => { flushSync(() => saveTheme(theme)); setLight({}, true); }, from);
}

export function ThemeSwitch({ labels = false, className = "" }: { labels?: boolean; className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readTheme, () => "system");
  return (
    <Glide on={theme} className={`theme-switch ${labels ? "labels" : ""} ${className}`} role="radiogroup" aria-label="Appearance">
      {OPTIONS.map(([value, label, Icon]) => (
        <button key={value} type="button" role="radio" aria-checked={theme === value} aria-label={label} title={label} onClick={(e) => pick(value, e.currentTarget)}>
          <Icon />{labels && <span>{label}</span>}
        </button>
      ))}
    </Glide>
  );
}
