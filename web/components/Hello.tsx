import { useState, type CSSProperties } from "react";
import Words from "./Words";
import type { Section } from "@/lib/light";

// Ideas for an empty chat. Tapping one puts it in the chat bar, ready to finish or send.
const STARTERS: Record<Section, [string, string][]> = {
  chat: [["Explain it simply", "Explain in simple words: "], ["Write an email", "Write a short, polite email to "], ["Make a plan", "Make a simple plan for "]],
  code: [["Snake game", "Build a snake game I can play in the browser"], ["Portfolio page", "Build a one-page portfolio website for "], ["To-do app", "Build a to-do list app with a clean design"]],
  image: [["Cosy library", "A fox reading in a cosy library, warm lamp light, oil painting"], ["Rainy city", "A neon city street in the rain at night, cinematic photo"], ["Paper village", "A mountain village made of folded paper, soft morning light"]],
};
const TITLES: Record<Section, string> = { chat: "What can I help with?", code: "What do you want to build?", image: "What should I paint?" };
const NOTES: Record<Section, string> = {
  chat: "Ask anything, in any language.",
  code: "Describe an app, game or page. TAIZU writes it and you can run it right here.",
  image: "Describe a picture: what's in it, the style, the light. Pictures aren't stored on our servers; download the ones you like.",
};

type Props = { section: Section; name?: string; temp: boolean; /** Milliseconds before the first word. */ wait: number; onPick: (text: string) => void };

/** The start of an empty chat. */
export default function Hello({ section, name, temp, wait, onPick }: Props) {
  const [delay] = useState(wait); // fixed once it is on screen, so the words never jump
  const title = temp ? "Temporary chat" : section === "chat" && name ? `Hi ${name}, what can I help with?` : TITLES[section];
  return (
    <div className="hello" style={{ "--wait": `${delay}ms` } as CSSProperties}>
      <h1><Words text={title} /></h1>
      <div className="sub">{temp ? "This chat won't be saved or shown in your history. It's gone when you leave." : NOTES[section]}</div>
      {!temp && (
        <div className="starters">
          {STARTERS[section].map(([label, text], i) => (
            <button key={label} className="btn" style={{ "--n": i } as CSSProperties} onClick={() => onPick(text)}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
