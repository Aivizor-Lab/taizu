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
  | { type: "error"; message: string; final?: boolean } // final: trying again won't help
  | { type: "again" }; // the answer starts over, so what was shown of it goes

let countryP: Promise<string> | null = null;
// Country code from Vercel, so the router can skip models that may not serve that region.
export function country(): Promise<string> {
  countryP ??= fetch("/api/geo").then((r) => r.json()).then((j) => j.country || "").catch(() => "");
  return countryP;
}

// Its name in English, so a search for prices or weather fits where the user is.
export function placeName(code: string): string {
  try { return (code && new Intl.DisplayNames(["en"], { type: "region" }).of(code)) || ""; } catch { return ""; }
}

// The free server sleeps when idle. Wake it early so the first message is quick.
export function warmUp(): void {
  if (!API_URL) return;
  fetch(`${API_URL}/health`, { cache: "no-store" }).catch(() => {});
  country();
}

const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const refusal = (r: Response, otherwise: string) => r.json().then((j) => (typeof j.detail === "string" ? j.detail : otherwise)).catch(() => otherwise) as Promise<string>;

async function headers(): Promise<Record<string, string>> {
  const token = (await supabase()?.auth.getSession())?.data.session?.access_token;
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// Wait until the server answers /health: about 90 seconds, or five minutes while this device is offline.
async function waitForServer(signal?: AbortSignal): Promise<boolean> {
  for (let i = 0; i < 300; i += navigator.onLine === false ? 3 : 10) {
    if (signal?.aborted) return false;
    if (navigator.onLine !== false) {
      try {
        const r = await fetch(`${API_URL}/health`, { cache: "no-store", signal });
        if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) return true;
      } catch {}
    }
    await pause(3000);
  }
  return false;
}

const LOST = "lost"; // the connection, not the request, went wrong
const TRIES = 4; // times a request is sent before giving up
const SILENCE = 30_000; // the server gives a sign of life every 10 seconds, so after this long the connection is dead

function within<T>(job: Promise<T>, ms: number): Promise<T> {
  let timer = 0;
  return Promise.race([job, new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error(LOST)), ms); })]).finally(() => clearTimeout(timer));
}

/** Sends a request to a server that may be asleep, restarting or out of reach. Then it throws "lost", with the reason if the server gave one. */
function sender(path: string, signal?: AbortSignal): (body: string) => Promise<Response> {
  let signedIn = false;
  return async (body) => {
    const h = await headers();
    // While the device was offline the sign-in may have run out. Then this isn't suddenly a visitor.
    if (signedIn && !h.Authorization) throw new Error(LOST);
    signedIn = Boolean(h.Authorization);
    let r: Response;
    try { r = await fetch(`${API_URL}${path}`, { method: "POST", headers: h, body, signal }); } catch (e) { throw signal?.aborted ? e : new Error(LOST); }
    const json = (r.headers.get("content-type") ?? "").match(/event-stream|json/);
    if (r.status === 502 && !json || r.status === 503 || !json) throw new Error(LOST, { cause: r.status === 503 && json ? await refusal(r, "") : "" });
    return r;
  };
}

/**
 * Asks for an answer and passes on its parts. Every message has its own id: if the connection drops, or the server
 * restarts, the same message is sent again and the answer goes on where it stopped, without being counted twice.
 * onWaiting: the server can't be reached right now. midway: some of the answer is here already.
 */
export async function streamChat(
  body: { messages: { role: "user" | "assistant"; content: string | { type: "text"; text: string }[] | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] }[]; mode: "best" | "fast"; safe: boolean; tone?: string; language?: string; web?: boolean; section?: "chat" | "code" | "image"; memory?: string[]; memory_on?: boolean; heard?: string },
  onEvent: (e: ChatEvent) => void,
  onWaiting: (midway: boolean) => void = () => {},
  signal?: AbortSignal,
): Promise<void> {
  const id = crypto.randomUUID(), code = await country();
  const ask = { ...body, id, country: code || undefined, place: body.safe ? undefined : placeName(code) || undefined, utc_offset: -new Date().getTimezoneOffset() };
  const send = sender("/chat", signal);
  let seen = 0, any = false; // the place in the answer up to which it is here

  // The answer goes on by itself for people who lost their connection, so Stop has to be said.
  const stop = () => { headers().then((h) => fetch(`${API_URL}/stop`, { method: "POST", headers: h, body: JSON.stringify({ id }), keepalive: true })).catch(() => {}); };
  signal?.addEventListener("abort", stop, { once: true });

  /** Reads until the answer says that it has ended. */
  const read = async (stream: ReadableStream<Uint8Array>): Promise<void> => {
    const reader = stream.getReader(), dec = new TextDecoder();
    let buf = "", first = true;
    try {
      for (;;) {
        const { value, done } = await within(reader.read(), SILENCE);
        if (done) throw new Error(LOST);
        buf += dec.decode(value, { stream: true });
        for (let i; (i = buf.indexOf("\n\n")) >= 0;) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 2);
          if (!line.startsWith("data:")) continue;
          let ev: ChatEvent & { n?: number };
          try { ev = JSON.parse(line.slice(5)); } catch { continue; }
          if (first && any && !(ev.n && ev.n > seen)) onEvent({ type: "again" }); // the server restarted: a new answer
          first = false;
          any = true;
          seen = ev.n ?? 0;
          onEvent(ev);
          if (ev.type === "done" || ev.type === "error") return;
        }
      }
    } finally { reader.cancel().catch(() => {}); }
  };

  try {
    for (let tries = 1; ; tries++) {
      try {
        const r = await send(JSON.stringify({ ...ask, seen }));
        if (!r.ok || !r.body) {
          const message = await refusal(r, "TAIZU couldn't answer right now. Please try again.");
          onEvent({ type: "error", message, final: r.status !== 429 || /today/.test(message) });
          return;
        }
        return await read(r.body);
      } catch (e) {
        if (signal?.aborted) throw e;
        if (tries < TRIES) {
          onWaiting(any);
          if (await waitForServer(signal)) { await pause(tries * 300); continue; }
        }
        const why = e instanceof Error && typeof e.cause === "string" && e.cause;
        if (!why || signal?.aborted) throw new Error(signal?.aborted ? "stopped" : "unreachable");
        onEvent({ type: "error", message: why });
        return;
      }
    }
  } finally { signal?.removeEventListener("abort", stop); }
}

/**
 * A request with one result, such as a picture. If the connection drops it is sent again with the same id, so it is
 * made and counted once. Throws a message that can be shown.
 */
export async function askOnce<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
  const text = JSON.stringify({ ...body, id: crypto.randomUUID() }), send = sender(path, signal);
  for (let tries = 1; ; tries++) {
    let r: Response;
    try { r = await send(text); } catch (e) {
      if (signal?.aborted) throw e;
      if (tries < TRIES && await waitForServer(signal)) { await pause(tries * 300); continue; }
      throw new Error((e instanceof Error && typeof e.cause === "string" && e.cause) || "TAIZU couldn't reach the server. Check your connection and try again.");
    }
    if (r.ok) return r.json();
    const message = await refusal(r, "TAIZU couldn't do this right now. Please try again in a minute.");
    throw Object.assign(new Error(message), { final: r.status < 500 && (r.status !== 429 || /today/.test(message)) });
  }
}

const VOICE_WAIT = 20_000; // then the voice of the device reads instead

/** A piece of an answer as sound. Throws when no natural voice can read it; it isn't tried again, because the device can read too. */
export async function aloud(body: { text: string; sample: string; safe: boolean; language?: string }, signal: AbortSignal): Promise<Blob> {
  if (!API_URL) throw new Error("no server");
  const h = await headers(), code = await country(), late = new AbortController(), timer = setTimeout(() => late.abort(), VOICE_WAIT);
  const stop = () => late.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const r = await fetch(`${API_URL}/speak`, { method: "POST", headers: h, body: JSON.stringify({ ...body, country: code || undefined }), signal: late.signal });
    if (!r.ok) throw new Error(await refusal(r, "no voice"));
    return await r.blob();
  } finally { clearTimeout(timer); signal.removeEventListener("abort", stop); }
}

export type Used = Record<"chat" | "safe" | "image" | "voice" | "web", [used: number, most: number]>;
/** How much of today the signed-in user has used. */
export async function usage(): Promise<Used> {
  const r = await fetch(`${API_URL}/usage`, { headers: await headers(), cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
