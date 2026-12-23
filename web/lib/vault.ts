// Encrypts chat text in the browser before it is saved (AES-256-GCM).
// The user's key comes from TAIZU's server, not from the database. Each chat gets its own key derived from it,
// so a share link can carry the key to one chat and nothing else.
const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";
const STORE = "taizu-vault";
const FORMAT = /^tz1:([0-9a-f]{8}):([A-Za-z0-9_-]+)$/;
export const ENCRYPTED_LIKE = "tz1:%";
export const LOCKED = "🔒 This text couldn't be unlocked.";

type Ring = { uid: string; current: string; keys: Record<string, string> };
type Session = { uid: string; token: string };
type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();
const toB64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

let ring: Ring | null = null;
let pending: { uid: string; p: Promise<Ring | null> } | null = null;

function remembered(uid: string): Ring | null {
  if (ring?.uid === uid) return ring;
  try {
    const r = JSON.parse(localStorage.getItem(STORE) ?? "null") as Ring | null;
    if (r?.uid === uid && r.keys?.[r.current]) return (ring = r);
  } catch {}
  return null;
}

export function lockVault(): void {
  ring = null;
  pending = null;
  try { localStorage.removeItem(STORE); } catch {}
}

async function askServer(s: Session): Promise<Ring | null> {
  for (let i = 0; ; i++) {
    let r: Response | null = null;
    try { r = await fetch(`${API_URL}/key`, { headers: { Authorization: `Bearer ${s.token}` }, cache: "no-store" }); } catch {}
    if (r?.status === 404) return remembered(s.uid); // an older server without encryption
    if (r?.ok) {
      const { key, kid } = (await r.json()) as { key: string | null; kid: string | null };
      if (!key || !kid) return remembered(s.uid);
      const next: Ring = { uid: s.uid, current: kid, keys: { ...remembered(s.uid)?.keys, [kid]: key } };
      ring = next;
      try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
      return next;
    }
    if (r?.status === 401 || i >= 5) throw new Error("no-key");
    await new Promise((res) => setTimeout(res, 2000)); // the server may be waking up
  }
}

// null means the server has no encryption set up. If the server can't be reached this throws,
// so text is never saved unencrypted by accident.
async function getRing(s: Session): Promise<Ring | null> {
  if (!API_URL) return null;
  if (pending?.uid !== s.uid) {
    const p = askServer(s);
    pending = { uid: s.uid, p };
    p.catch(() => { if (pending?.p === p) pending = null; });
  }
  return remembered(s.uid) ?? pending!.p;
}

async function scopeKey(userKey: string, scope: string): Promise<Bytes> {
  const base = await crypto.subtle.importKey("raw", fromB64(userKey), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: enc.encode(`taizu:${scope}`) }, base, 256));
}

const aes = (raw: Bytes, use: "encrypt" | "decrypt") => crypto.subtle.importKey("raw", raw, "AES-GCM", false, [use]);

async function open(value: string, raw: Bytes, scope: string): Promise<string> {
  const data = fromB64(FORMAT.exec(value)![2]);
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.subarray(0, 12), additionalData: enc.encode(scope) }, await aes(raw, "decrypt"), data.subarray(12));
  return new TextDecoder().decode(out);
}

export const isEncrypted = (v: string) => FORMAT.test(v);

export async function lock(s: Session, scope: string, text: string): Promise<string> {
  const r = await getRing(s);
  if (!r) return text;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(scope) }, await aes(await scopeKey(r.keys[r.current], scope), "encrypt"), enc.encode(text)));
  const all = new Uint8Array(12 + body.length);
  all.set(iv);
  all.set(body, 12);
  return `tz1:${r.current}:${toB64(all)}`;
}

// Text saved before encryption existed is returned as it is.
export async function unlock(s: Session, scope: string, value: string): Promise<string> {
  const m = FORMAT.exec(value);
  if (!m) return value;
  let r = await getRing(s);
  if (!r?.keys[m[1]] && pending) r = await pending.p;
  const key = r?.keys[m[1]];
  if (!key) return LOCKED;
  try { return await open(value, await scopeKey(key, scope), scope); } catch { return LOCKED; }
}

export async function encryptionOn(s: Session): Promise<boolean> {
  return (await getRing(s)) !== null;
}

export const chatScope = (conversationId: string) => `chat:${conversationId}`;

// The part after # in a share link. Browsers don't send it to any server.
export async function shareSecret(s: Session, conversationId: string): Promise<string | null> {
  const r = await getRing(s);
  return r ? `${conversationId}.${toB64(await scopeKey(r.keys[r.current], chatScope(conversationId)))}` : null;
}

export async function unlockShared(value: string, secret: string): Promise<string> {
  if (!isEncrypted(value)) return value;
  const [id, key] = secret.split(".");
  if (!id || !key) throw new Error("no-share-key");
  try { return await open(value, fromB64(key), chatScope(id)); } catch { throw new Error("no-share-key"); }
}
