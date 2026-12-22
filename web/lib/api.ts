import { supabase } from "./supabase";

// The TAIZU backend (Smart Router). Without it, the app shows preview answers.
export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

export type ChatEvent =
  | { type: "category"; category: string }
  | { type: "model" | "switch"; model: string; id: string; safe: boolean }
  | { type: "delta"; text: string }
  | { type: "done"; model: string }
  | { type: "error"; message: string };

let countryP: Promise<string> | null = null;
// Country code from Vercel, so the router can skip models that may not serve that region.
function country(): Promise<string> {
  countryP ??= fetch("/api/geo").then((r) => r.json()).then((j) => j.country || "").catch(() => "");
  return countryP;
}

export async function streamChat(
  body: { messages: { role: "user" | "assistant"; content: string }[]; mode: "best" | "fast"; safe: boolean; tone?: string },
  onEvent: (e: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const token = (await supabase()?.auth.getSession())?.data.session?.access_token;
  const r = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
    body: JSON.stringify({ ...body, country: (await country()) || undefined }),
    signal,
  });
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
