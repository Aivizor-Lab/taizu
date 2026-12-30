import { supabase } from "./supabase";

// The TAIZU backend (Smart Router). Without it, the app shows preview answers.
export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

export type ChatEvent =
  | { type: "category"; category: string }
  | { type: "searching" }
  | { type: "notice"; message: string }
  | { type: "sources"; sources: { title: string; url: string }[] }
  | { type: "model" | "switch"; model: string; id: string; safe: boolean; host?: string }
  | { type: "delta"; text: string }
  | { type: "done"; model: string }
  | { type: "error"; message: string };

let countryP: Promise<string> | null = null;
// Country code from Vercel, so the router can skip models that may not serve that region.
export function country(): Promise<string> {
  countryP ??= fetch("/api/geo").then((r) => r.json()).then((j) => j.country || "").catch(() => "");
  return countryP;
}

// Its name in English, so a search for prices or weather fits where the user is.
function placeName(code: string): string {
  try { return (code && new Intl.DisplayNames(["en"], { type: "region" }).of(code)) || ""; } catch { return ""; }
}

// The free server sleeps when idle. Wake it early so the first message is quick.
export function warmUp(): void {
  if (!API_URL) return;
  fetch(`${API_URL}/health`, { cache: "no-store" }).catch(() => {});
  country();
}

// Wait until the server answers /health (up to about 90 seconds).
async function waitForServer(onWaiting: () => void, signal?: AbortSignal): Promise<boolean> {
  onWaiting();
  for (let i = 0; i < 30; i++) {
    if (signal?.aborted) return false;
    try {
      const r = await fetch(`${API_URL}/health`, { cache: "no-store" });
      if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) return true;
    } catch {}
    await new Promise((res) => setTimeout(res, 3000));
  }
  return false;
}

export async function streamChat(
  body: { messages: { role: "user" | "assistant"; content: string | { type: "text"; text: string }[] | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] }[]; mode: "best" | "fast"; safe: boolean; tone?: string; language?: string; web?: boolean; section?: "chat" | "code" | "image"; memory?: string[]; memory_on?: boolean },
  onEvent: (e: ChatEvent) => void,
  onWaking: () => void = () => {},
  signal?: AbortSignal,
): Promise<void> {
  const token = (await supabase()?.auth.getSession())?.data.session?.access_token;
  const code = await country();
  const payload = JSON.stringify({ ...body, country: code || undefined, place: body.safe ? undefined : placeName(code) || undefined, utc_offset: -new Date().getTimezoneOffset() });
  const post = () => fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: payload,
    signal,
  });
  let r: Response;
  try {
    r = await post();
    if (r.status === 502 || r.status === 503 || !(r.headers.get("content-type") ?? "").match(/event-stream|json/)) throw new Error("waking");
  } catch (e) {
    if (signal?.aborted) throw e;
    // Server asleep or restarting: wake it, then send once more.
    if (!(await waitForServer(onWaking, signal))) throw new Error(signal?.aborted ? "stopped" : "unreachable");
    try {
      r = await post();
    } catch (e) {
      if (signal?.aborted) throw e;
      // The server is up but this request failed: not the user's connection.
      onEvent({ type: "error", message: "TAIZU's server had a problem with this message. Please try again in a minute." });
      return;
    }
  }
  if (!r.ok || !r.body) {
    let message = "TAIZU couldn't answer right now. Please try again.";
    try { message = (await r.json()).detail ?? message; } catch {}
    onEvent({ type: "error", message });
    return;
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 2);
      if (line.startsWith("data:")) {
        try { onEvent(JSON.parse(line.slice(5))); } catch {}
      }
    }
  }
}
