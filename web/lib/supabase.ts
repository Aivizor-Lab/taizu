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
