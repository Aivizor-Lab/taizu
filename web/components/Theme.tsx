"use client";

import { useEffect, useSyncExternalStore } from "react";
import { IconMoon, IconSun, IconSystem } from "./icons";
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

export function ThemeSwitch({ labels = false, className = "" }: { labels?: boolean; className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readTheme, () => "system");
  return (
    <div className={`theme-switch ${labels ? "labels" : ""} ${className}`} role="radiogroup" aria-label="Appearance">
      {OPTIONS.map(([value, label, Icon]) => (
        <button key={value} type="button" role="radio" aria-checked={theme === value} aria-label={label} title={label} onClick={() => saveTheme(value)}>
          <Icon />{labels && <span>{label}</span>}
        </button>
      ))}
    </div>
  );
}
