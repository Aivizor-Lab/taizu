import { supabase } from "./supabase";
import { API_URL } from "./api";

export type ImageSize = "square" | "portrait" | "landscape";

// Clear requests to make a picture (not questions about a picture).
const MAKE = /\b(draw|generate|create|make|paint|design|render|sketch)\b[^.?!]{0,40}\b(image|picture|photo|drawing|painting|illustration|logo|wallpaper|poster|art|artwork|icon)\b|\b(tasveer|tasweer|tasvir|image|picture|photo)\b[^.?!]{0,30}\b(bana|banao|banado|bana do|bnao|bna do)\b/i;
export function wantsImage(text: string): boolean {
  return MAKE.test(text);
}

export async function makeImage(prompt: string, size: ImageSize): Promise<{ image: string; model: string }> {
  const token = (await supabase()?.auth.getSession())?.data.session?.access_token;
  let r: Response;
  try {
    r = await fetch(`${API_URL}/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
      body: JSON.stringify({ prompt, size }),
    });
  } catch {
    throw new Error("TAIZU couldn't reach the server. Check your connection and try again.");
  }
  if (!r.ok) {
    let msg = "Couldn't make the image right now. Please try again in a minute.";
    try { msg = (await r.json()).detail ?? msg; } catch {}
    throw new Error(msg);
  }
  return r.json();
}

// Saved chats keep only a note: pictures are not stored on TAIZU's servers.
export const GEN_TAG = "<<<TAIZU_IMAGE_MADE>>>";
