import type { ZuRole } from "@/components/Zu";

// Phase 0 preview only. In Phase 2 these come from the backend's Smart Router.
export type Category = "chat" | "code" | "research" | "image" | "music";

export const PREVIEW_MODELS: Record<Category, { best: string; fast: string }> = {
  chat: { best: "Gemini 4 Hydrogen", fast: "gpt-oss-120b" },
  code: { best: "Gemini 4 Hydrogen", fast: "GLM-4.5-Flash" },
  research: { best: "Gemini 4 Hydrogen + search", fast: "Gemini Flash-Lite + search" },
  image: { best: "FLUX 2 Klein", fast: "FLUX 2 Klein" },
  music: { best: "Gemini 4 Hydrogen", fast: "gpt-oss-120b" },
};

export const ZU_ROLE: Record<Category, ZuRole> = {
  chat: "host",
  code: "developer",
  research: "professor",
  image: "artist",
  music: "listener",
};

export const SAMPLE_REPLIES: Record<Category, string> = {
  chat: "Sure! Here is a short, friendly answer to get you started. In the real TAIZU, the Smart Router picks the best model for each question, and Zu shows what it is doing.",
  code: "Here is a fixed version of your function. The bug was an off-by-one error in the loop, so the last item was skipped. Use range(len(items)) instead of range(len(items) - 1).",
  research: "Great question. In short: neural networks learn by adjusting millions of small weights until their predictions match the examples they see. I can explain each step with a diagram if you like.",
  image: "Your image is being painted. In the real TAIZU it appears here in a few seconds, ready to download or edit.",
  music: "Here are three calm study playlists and why each one works for focus.",
};

// Simple keyword rules, the same idea the router will start with.
export function detectCategory(text: string): Category {
  const t = text.toLowerCase();
  if (/code|python|error|bug|function|javascript|html/.test(t)) return "code";
  if (/image|draw|picture|logo|paint|photo/.test(t)) return "image";
  if (/why|how|explain|research|what is|science|history/.test(t)) return "research";
  if (/song|music|playlist/.test(t)) return "music";
  return "chat";
}

export const SAMPLE_CHATS = [
  "Trip plan for Hunza",
  "Fix my Python error",
  "Logo color ideas",
  "Essay on climate change",
  "Explain neural networks",
];
