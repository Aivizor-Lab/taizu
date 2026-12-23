import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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
  return data ?? [];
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
  return (data ?? []) as StoredMessage[];
}

export async function createConversation(title: string, folderId: string | null = null): Promise<Conversation> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const { data, error } = await sb
    .from("conversations")
    .insert({ title: title.slice(0, 60) || "New chat", folder_id: folderId })
    .select("id, title, updated_at, folder_id, share_token")
    .single();
  if (error) throw error;
  return data;
}

export async function saveMessage(
  conversationId: string,
  m: { role: "user" | "assistant"; content: string; model?: string; category?: string; mode?: string },
): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("messages").insert({ conversation_id: conversationId, ...m });
  if (error) throw error;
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
  return data ?? [];
}

export async function createFolder(name: string, position: number): Promise<Folder> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const { data, error } = await sb.from("folders").insert({ name: name.slice(0, 60), position }).select("id, name, position").single();
  if (error) throw error;
  return data;
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from("folders").update({ name: name.slice(0, 60) }).eq("id", id);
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

export async function loadSharedChat(token: string): Promise<SharedRow[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("get_shared_chat", { p_token: token });
  if (error) throw error;
  return (data ?? []) as SharedRow[];
}

// Share token of a chat someone opened and wants to keep going after signing in.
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

// Removes the newest TAIZU answer in a chat (used by Regenerate).
export async function deleteLastAnswer(conversationId: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { data } = await sb.from("messages").select("id").eq("conversation_id", conversationId)
    .eq("role", "assistant").order("created_at", { ascending: false }).limit(1);
  if (data?.[0]) await sb.from("messages").delete().eq("id", data[0].id);
}

// Deletes the account and everything saved in it. Can't be undone.
export async function deleteMyAccount(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("offline");
  const { error } = await sb.rpc("delete_my_account");
  if (error) throw error;
  await sb.auth.signOut({ scope: "local" }).catch(() => {});
}

// Everything this user has saved, for "Download my data".
export async function exportMyData(): Promise<unknown> {
  const sb = supabase();
  if (!sb) return {};
  const [folders, conversations, messages, memories] = await Promise.all([
    sb.from("folders").select("id, name, created_at"),
    sb.from("conversations").select("id, title, folder_id, section, created_at, updated_at"),
    sb.from("messages").select("conversation_id, role, content, model, created_at").order("created_at"),
    sb.from("memories").select("content, created_at").order("created_at"),
  ]);
  return { exported_at: new Date().toISOString(), memories: memories.data ?? [], folders: folders.data ?? [], conversations: conversations.data ?? [], messages: messages.data ?? [] };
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
  const { data, error } = await sb.from("memories").select("id, content, created_at").order("created_at", { ascending: false }).limit(60);
  if (error) throw error;
  return data ?? [];
}

export async function addMemory(content: string): Promise<Memory> {
  const sb = supabase();
  if (!sb) throw new Error("offline");
  const { data, error } = await sb.from("memories").insert({ content: content.slice(0, 300) }).select("id, content, created_at").single();
  if (error) throw error;
  return data;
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
