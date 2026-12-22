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

export type Conversation = { id: string; title: string; updated_at: string };
export type StoredMessage = { id: string; role: "user" | "assistant"; content: string; model: string | null; created_at: string };

export async function listConversations(): Promise<Conversation[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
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

export async function createConversation(title: string): Promise<Conversation> {
  const sb = supabase();
  if (!sb) throw new Error("Not connected");
  const { data, error } = await sb
    .from("conversations")
    .insert({ title: title.slice(0, 60) || "New chat" })
    .select("id, title, updated_at")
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
