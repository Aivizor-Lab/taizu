import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ENCRYPTED_LIKE, chatScope, encryptionOn, lock, lockVault, shareSecret, unlock, unlockShared } from "./vault";

// Browser client. The publishable key is safe in the browser; RLS protects the data.
let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

// Who is signed in, for encrypting and decrypting their text.
async function me(sb: SupabaseClient): Promise<{ uid: string; token: string }> {
  const s = (await sb.auth.getSession()).data.session;
  if (!s) throw new Error("signed-out");
  return { uid: s.user.id, token: s.access_token };
}

export type Conversation = { id: string; title: string; updated_at: string; folder_id: string | null; share_token: string | null };
export type Folder = { id: string; name: string; position: number };
export type SharedRow = { title: string; role: "user" | "assistant"; content: string; model: string | null; created_at: string };
export type StoredMessage = { id: string; role: "user" | "assistant"; content: string; model: string | null; created_at: string };

export async function listConversations(): Promise<Conversation[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("conversations")
    .select("id, title, updated_at, folder_id, share_token")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  if (!data?.length) return [];
  const u = await me(sb);
  return Promise.all(data.map(async (c) => ({ ...c, title: await unlock(u, chatScope(c.id), c.title) })));
}

export async function loadMessages(conversationId: string): Promise<StoredMessage[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("messages")
    .select("id, role, content, model, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!data?.length) return [];
  const u = await me(sb);
  return Promise.all((data as StoredMessage[]).map(async (m) => ({ ...m, content: await unlock(u, chatScope(conversationId), m.content) })));
}

// A row with its own id may be sent twice, when the reply to the first try got lost. The second try finds it saved.
const saved = (e: { code?: string } | null) => e?.code === "23505";
/** The database has no room for more of this person's rows (supabase/migrations/0006). */
export const noRoom = (e: unknown) => (e as { code?: string } | null)?.code === "P0001";

// The id is made here, because the title is encrypted with this chat's own key.
export async function createConversation(title: string, folderId: string | null = null, id: string = crypto.randomUUID()): Promise<Conversation> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const plain = title.replace(/\s+/g, " ").trim().slice(0, 60) || "New chat";
  const { data, error } = await sb
    .from("conversations")
    .insert({ id, title: await lock(await me(sb), chatScope(id), plain), folder_id: folderId })
    .select("id, title, updated_at, folder_id, share_token")
    .single();
  if (error && !saved(error)) throw error;
  return { ...(data ?? { id, updated_at: new Date().toISOString(), folder_id: folderId, share_token: null }), title: plain };
}

export async function saveMessage(
  conversationId: string,
  m: { role: "user" | "assistant"; content: string; model?: string; category?: string; mode?: string },
  id: string = crypto.randomUUID(),
): Promise<string> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const content = await lock(await me(sb), chatScope(conversationId), m.content);
  const { error } = await sb.from("messages").insert({ id, conversation_id: conversationId, ...m, content });
  if (error && !saved(error)) throw error;
  return id;
}

// Saves an answer the user edited in the Canvas.
export async function updateMessage(conversationId: string, id: string, content: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const { data, error } = await sb.from("messages")
    .update({ content: await lock(await me(sb), chatScope(conversationId), content) }).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("not-found");
}

export async function deleteConversation(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("conversations").delete().eq("id", id);
  if (error) throw error;
}

export async function listFolders(): Promise<Folder[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("folders").select("id, name, position").order("position").order("created_at");
  if (error) throw error;
  if (!data?.length) return [];
  const u = await me(sb);
  return Promise.all(data.map(async (f) => ({ ...f, name: await unlock(u, "folders", f.name) })));
}

export async function createFolder(name: string, position: number): Promise<Folder> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const plain = name.slice(0, 60);
  const { data, error } = await sb.from("folders").insert({ name: await lock(await me(sb), "folders", plain), position }).select("id, name, position").single();
  if (error) throw error;
  return { ...data, name: plain };
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("folders").update({ name: await lock(await me(sb), "folders", name.slice(0, 60)) }).eq("id", id);
  if (error) throw error;
}

// Deleting a folder keeps its chats; they move back to "Your chats".
export async function deleteFolder(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("folders").delete().eq("id", id);
  if (error) throw error;
}

export async function moveConversation(id: string, folderId: string | null): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("conversations").update({ folder_id: folderId }).eq("id", id);
  if (error) throw error;
}

// Turn sharing on (returns the token) or off (null).
export async function setSharing(id: string, on: boolean): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const token = on ? crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 8) : null;
  const { error } = await sb.from("conversations").update({ share_token: token }).eq("id", id);
  if (error) throw error;
  return token;
}

// The part of a share link after #: the key to this one chat. null when encryption is not set up.
export async function shareLinkKey(id: string): Promise<string | null> {
  const sb = supabase();
  return sb ? shareSecret(await me(sb), id) : null;
}

// Takes "token#key", the end of a share link. Throws "no-share-key" if the key is missing or wrong.
export async function loadSharedChat(link: string): Promise<SharedRow[]> {
  const [token, secret = ""] = link.split("#");
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("get_shared_chat", { p_token: token });
  if (error) throw error;
  return Promise.all(((data ?? []) as SharedRow[]).map(async (r) => ({
    ...r, title: await unlockShared(r.title, secret), content: await unlockShared(r.content, secret),
  })));
}

// Share link ending (token#key) of a chat someone opened and wants to keep going after signing in.
export const CONTINUE_KEY = "taizu-continue";

export const TONES = ["friendly", "professional", "concise", "detailed", "playful"] as const;
export type Tone = (typeof TONES)[number];

export async function loadTone(userId: string): Promise<Tone> {
  const sb = supabase();
  if (!sb) return "friendly";
  const { data } = await sb.from("profiles").select("tone").eq("id", userId).maybeSingle();
  return (TONES as readonly string[]).includes(data?.tone) ? (data!.tone as Tone) : "friendly";
}

export async function saveTone(userId: string, tone: Tone): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("profiles").update({ tone }).eq("id", userId);
  if (error) throw error;
}

// Removes an answer that is being replaced (used by Regenerate).
export async function deleteMessage(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("messages").delete().eq("id", id);
  if (error) throw error;
}

// Deletes the account and everything saved in it. Can't be undone.
export async function deleteMyAccount(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("offline");
  const { error } = await sb.rpc("delete_my_account");
  if (error) throw error;
  lockVault();
  await sb.auth.signOut({ scope: "local" }).catch(() => {});
}

// Everything this user has saved, for "Download my data".
export async function exportMyData(): Promise<unknown> {
  const sb = supabase();
  if (!sb) return {};
  const u = await me(sb);
  // The database returns at most 1,000 rows at a time, so read page by page.
  const all = async <T,>(table: string, columns: string): Promise<T[]> => {
    const rows: T[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select(columns).order("created_at").order("id").range(from, from + 999);
      if (error) throw error;
      rows.push(...((data ?? []) as T[]));
      if ((data?.length ?? 0) < 1000) return rows;
    }
  };
  // Without migration 0006 there are no counts yet. That must not stop the download.
  const counts = sb.from("usage_daily").select("day, kind, used").order("day").then(({ data }) => data ?? []);
  const [folders, conversations, messages, memories, daily_counts] = await Promise.all([
    all<{ name: string }>("folders", "id, name, created_at"),
    all<{ id: string; title: string }>("conversations", "id, title, folder_id, section, created_at, updated_at"),
    all<{ conversation_id: string; content: string }>("messages", "id, conversation_id, role, content, model, created_at"),
    all<{ content: string }>("memories", "id, content, created_at"),
    counts,
  ]);
  return {
    exported_at: new Date().toISOString(),
    daily_counts,
    memories: await Promise.all(memories.map(async (m) => ({ ...m, content: await unlock(u, "memories", m.content) }))),
    folders: await Promise.all(folders.map(async (f) => ({ ...f, name: await unlock(u, "folders", f.name) }))),
    conversations: await Promise.all(conversations.map(async (c) => ({ ...c, title: await unlock(u, chatScope(c.id), c.title) }))),
    messages: await Promise.all(messages.map(async (m) => ({ ...m, content: await unlock(u, chatScope(m.conversation_id), m.content) }))),
  };
}

// Encrypts what this user saved before encryption existed. Safe to stop and run again.
export async function encryptOldData(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const u = await me(sb);
  if (!(await encryptionOn(u))) return;
  const jobs: [table: string, column: string, scope: (r: Record<string, string>) => string, extra: string][] = [
    ["messages", "content", (r) => chatScope(r.conversation_id), ", conversation_id"],
    ["conversations", "title", (r) => chatScope(r.id), ""],
    ["folders", "name", () => "folders", ""],
    ["memories", "content", () => "memories", ""],
  ];
  for (const [table, column, scope, extra] of jobs) {
    for (;;) {
      const { data, error } = await sb.from(table).select(`id, ${column}${extra}`).not(column, "like", ENCRYPTED_LIKE).limit(50);
      if (error) throw error;
      const rows = (data ?? []) as unknown as Record<string, string>[];
      if (!rows.length) break;
      for (const r of rows) {
        const { data: done, error: e } = await sb.from(table).update({ [column]: await lock(u, scope(r), r[column]) }).eq("id", r.id).select("id");
        if (e) throw e;
        if (!done?.length) throw new Error("not-updated"); // never loop forever on a row that won't change
      }
    }
  }
}

export type Memory = { id: string; content: string; created_at: string };

export async function loadProfileSettings(userId: string): Promise<{ tone: Tone; memoryOn: boolean }> {
  const sb = supabase();
  if (!sb) return { tone: "friendly", memoryOn: true };
  const { data } = await sb.from("profiles").select("tone, memory_enabled").eq("id", userId).maybeSingle();
  return {
    tone: (TONES as readonly string[]).includes(data?.tone) ? (data!.tone as Tone) : "friendly",
    memoryOn: data?.memory_enabled ?? true,
  };
}

export async function saveMemoryEnabled(userId: string, on: boolean): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("profiles").update({ memory_enabled: on }).eq("id", userId);
  if (error) throw error;
}

export async function listMemories(): Promise<Memory[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("memories").select("id, content, created_at").order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  if (!data?.length) return [];
  const u = await me(sb);
  return Promise.all(data.map(async (m) => ({ ...m, content: await unlock(u, "memories", m.content) })));
}

export async function addMemory(content: string): Promise<Memory> {
  const sb = supabase();
  if (!sb) throw new Error("offline");
  const plain = content.slice(0, 300);
  const { data, error } = await sb.from("memories").insert({ content: await lock(await me(sb), "memories", plain) }).select("id, content, created_at").single();
  if (error) throw error;
  return { ...data, content: plain };
}

export async function deleteMemory(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("memories").delete().eq("id", id);
  if (error) throw error;
}

export async function clearMemories(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("memories").delete().not("id", "is", null);
  if (error) throw error;
}
