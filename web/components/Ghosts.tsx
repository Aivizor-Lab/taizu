"use client";

import { useEffect, useState, type CSSProperties } from "react";

type Look = "smile" | "boo" | "sleepy";
// Where each ghost floats around the empty chat: left and top in %, size in px, how far it is tilted, and which one it is.
const HOME: { look: Look; x: number; y: number; size: number; turn: number; phone?: { x: number; y: number; size: number } | null }[] = [
  { look: "boo", x: 13, y: 21, size: 92, turn: -9, phone: { x: 15, y: 17, size: 66 } },
  { look: "smile", x: 86, y: 25, size: 78, turn: 8, phone: { x: 85, y: 22, size: 58 } },
  { look: "sleepy", x: 27, y: 12, size: 46, turn: 6, phone: { x: 50, y: 11, size: 40 } },
  { look: "smile", x: 73, y: 11, size: 42, turn: -7, phone: null },
  { look: "smile", x: 80, y: 63, size: 84, turn: 6, phone: { x: 82, y: 64, size: 58 } },
  { look: "boo", x: 18, y: 65, size: 64, turn: -5, phone: { x: 17, y: 67, size: 50 } },
];

/** One small ghost: a white sheet, two eyes, and light caught on its edges. */
function Ghost({ look }: { look: Look }) {
  const sheet = "M15 100 C12 82 14 66 15 52 C17 26 32 11 50 11 C68 11 83 26 85 52 C86 66 88 82 85 100 Q79 110 73 101 Q67 92 61 101 Q55 111 50 101 Q44 92 38 101 Q33 111 27 101 Q21 92 15 100 Z";
  return (
    <svg viewBox="0 0 100 118">
      <path className="hem" d={`M15 88 C15 94 14 98 15 104 Q21 113 27 104 Q33 95 39 104 Q45 114 50 104 Q56 95 62 104 Q68 113 74 104 Q80 95 85 104 C86 98 85 94 85 88 Z`} fill="#b4c2ee" />
      <g className="cloth">
        <path d={sheet} fill="url(#ghost-sheet)" />
        <path d="M30 78 C28 86 28 92 28 98 M50 80 V98 M70 78 C72 86 72 92 72 98" stroke="#bcc8ef" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d={sheet} fill="none" stroke="#7f92d2" strokeWidth="1.2" strokeLinejoin="round" opacity="0.45" />
        <path d={sheet} fill="none" stroke="url(#ghost-rim)" strokeWidth="2.2" strokeLinejoin="round" />
        <ellipse cx="30" cy="62" rx="5" ry="2.6" fill="#ffb3c4" opacity="0.7" /><ellipse cx="70" cy="62" rx="5" ry="2.6" fill="#ffb3c4" opacity="0.7" />
        {look === "sleepy" ? (
          <path d="M33 50 Q39 55 45 50 M55 50 Q61 55 67 50 M46 63 Q50 66 54 63" stroke="#1c1d2b" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        ) : (
          <>
            <g className="eyes">
              <ellipse cx="39" cy="50" rx="5.6" ry="7.4" fill="#1c1d2b" /><circle cx="41.4" cy="46.6" r="2.1" fill="#fff" />
              <ellipse cx="61" cy="50" rx="5.6" ry="7.4" fill="#1c1d2b" /><circle cx="63.4" cy="46.6" r="2.1" fill="#fff" />
            </g>
            {look === "boo" ? <ellipse cx="50" cy="66" rx="4.6" ry="6" fill="#1c1d2b" /> : <path d="M45 63 Q50 68 55 63" stroke="#1c1d2b" strokeWidth="2.6" fill="none" strokeLinecap="round" />}
          </>
        )}
      </g>
    </svg>
  );
}

/** A temporary chat is haunted by small friendly ghosts: they come, and like the chat they are gone afterwards. */
export default function Ghosts({ on, chatting, hush }: { on: boolean; /** The chat has messages: most of them make room. */ chatting: boolean; /** The reader has scrolled up. */ hush: boolean }) {
  const [here, setHere] = useState(on);
  if (on && !here) setHere(true);
  useEffect(() => {
    if (on || !here) return;
    const t = setTimeout(() => setHere(false), 700);
    return () => clearTimeout(t);
  }, [on, here]);
  if (!here) return null;
  return (
    <div className={`ghosts ${on ? "" : "gone"} ${chatting ? "chatting" : ""} ${hush ? "hush" : ""}`} aria-hidden="true">
      <svg width="0" height="0" className="ghost-paint">
        <linearGradient id="ghost-sheet" gradientUnits="userSpaceOnUse" x1="36" y1="4" x2="58" y2="108"><stop stopColor="#fff" /><stop offset="0.5" stopColor="#f5f8ff" /><stop offset="1" stopColor="#ccd6f6" /></linearGradient>
        <linearGradient id="ghost-rim" gradientUnits="userSpaceOnUse" x1="13" y1="0" x2="87" y2="0"><stop stopColor="#6ea6ff" /><stop offset="0.24" stopColor="#fff" stopOpacity="0" /><stop offset="0.76" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#ffa35c" /></linearGradient>
      </svg>
      {HOME.map((g, i) => (
        <i key={i} className={`ghost home ${g.phone === null ? "wide" : ""} ${g.y > 50 ? "low" : ""}`} style={{ "--n": i, "--x": `${g.x}%`, "--y": `${g.y}%`, "--size": `${g.size}px`, "--px": `${g.phone?.x ?? g.x}%`, "--py": `${g.phone?.y ?? g.y}%`, "--psize": `${g.phone?.size ?? g.size}px`, "--turn": `${g.turn}deg` } as CSSProperties}>
          <i><Ghost look={g.look} /></i>
        </i>
      ))}
      <i className="ghost peek"><i><Ghost look="smile" /></i></i>
      <i className="ghost side left"><i><Ghost look="smile" /></i></i>
      <i className="ghost side right"><i><Ghost look="boo" /></i></i>
    </div>
  );
}
