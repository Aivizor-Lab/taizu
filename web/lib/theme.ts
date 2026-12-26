// Appearance. "system" (the default) follows the device. The choice is remembered in this browser only.
export type Theme = "system" | "light" | "dark";
export const THEME_KEY = "taizu-theme";
const THEME_EVENT = "taizu-theme-change";
export const THEME_BG = { light: "#f7f6f8", dark: "#0b0b0c" } as const; // same as --bg in globals.css
const LIGHT_QUERY = "(prefers-color-scheme: light)";

// Runs in <head> before the first paint, so the page never flashes in the wrong colours.
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("${LIGHT_QUERY}").matches?"light":"dark";document.documentElement.dataset.theme=t})()`;

let unsaved: Theme | null = null; // when the browser blocks storage, the choice lasts until the page closes

export function readTheme(): Theme {
  if (unsaved) return unsaved;
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch { return "system"; }
}

export function applyTheme() {
  const theme = readTheme();
  const look = theme === "system" ? (matchMedia(LIGHT_QUERY).matches ? "light" : "dark") : theme;
  const root = document.documentElement;
  // The phone's status bar follows the choice too.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_BG[look]));
  if (root.dataset.theme === look) return;
  // Everything changes at once; without this, parts with their own transitions would lag behind.
  root.classList.add("theme-switching");
  root.dataset.theme = look;
  void root.offsetWidth;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
}

export function saveTheme(theme: Theme) {
  try { localStorage.setItem(THEME_KEY, theme); unsaved = null; } catch { unsaved = theme; }
  applyTheme();
  window.dispatchEvent(new Event(THEME_EVENT));
}

export const subscribeTheme = (cb: () => void) => {
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(THEME_EVENT, cb); window.removeEventListener("storage", cb); };
};

// Follows the device while "System" is chosen, and other open TAIZU tabs.
export function watchTheme() {
  applyTheme();
  const mq = matchMedia(LIGHT_QUERY);
  mq.addEventListener("change", applyTheme);
  window.addEventListener("storage", applyTheme);
  return () => { mq.removeEventListener("change", applyTheme); window.removeEventListener("storage", applyTheme); };
}
