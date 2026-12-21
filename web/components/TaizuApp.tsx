"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Logo } from "./Logo";
import { Zu, type ZuMood, type ZuRole } from "./Zu";
import {
  IconAttach, IconChat, IconCode, IconFolder, IconGlobe, IconImage,
  IconMenu, IconMic, IconPlus, IconSearch, IconSend, IconSettings,
} from "./icons";
import {
  PREVIEW_MODELS, SAMPLE_CHATS, SAMPLE_REPLIES, ZU_ROLE, detectCategory, type Category,
} from "@/lib/preview";

type Msg = { id: number; from: "user" | "taizu"; text: string; model?: string; streaming?: boolean };
type Spot = "button" | "seat" | "corner";

const ZU_W = 150;
const ZU_H = (ZU_W * 470) / 400;
const CHAT_SCALE = 0.56;

export default function TaizuApp() {
  const [started, setStarted] = useState(false);
  const [logoDocked, setLogoDocked] = useState(false);
  const [mood, setMood] = useState<ZuMood>("hello");
  const [role, setRole] = useState<ZuRole>("host");
  const [fast, setFast] = useState(false);
  const [model, setModel] = useState(PREVIEW_MODELS.chat.best);
  const [modelFade, setModelFade] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const tryBtn = useRef<HTMLButtonElement>(null);
  const bigLogo = useRef<SVGSVGElement>(null);
  const logoSlot = useRef<SVGSVGElement>(null);
  const bar = useRef<HTMLFormElement>(null);
  const zuWrap = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const spot = useRef<Spot>("button");
  const pos = useRef({ x: 0, y: 0, s: 1 });
  const nextId = useRef(1);

  const still = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Where Zu should sit for the current spot.
  const targetFor = useCallback((s: Spot) => {
    if (s === "button" && tryBtn.current) {
      const r = tryBtn.current.getBoundingClientRect();
      return { x: r.left + r.width / 2 - ZU_W / 2, y: r.top - ZU_H + 16, s: 1 };
    }
    if (bar.current) {
      const r = bar.current.getBoundingClientRect();
      const x = s === "corner" ? r.right - ZU_W * CHAT_SCALE - 6 : r.left + r.width * 0.5 - (ZU_W * CHAT_SCALE) / 2;
      return { x, y: r.top - ZU_H * CHAT_SCALE + 12, s: CHAT_SCALE };
    }
    return pos.current;
  }, []);

  // Move Zu, with a little hop when asked.
  const moveZu = useCallback((s: Spot, hop: boolean) => {
    const el = zuWrap.current;
    if (!el) return;
    spot.current = s;
    const from = pos.current;
    const to = targetFor(s);
    const tf = (p: { x: number; y: number; s: number }) => `translate(${p.x}px,${p.y}px) scale(${p.s})`;
    if (hop && !still()) {
      const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - (s === "corner" ? 40 : 110), s: (from.s + to.s) / 2 };
      el.animate([{ transform: tf(from) }, { transform: tf(mid), offset: 0.45 }, { transform: tf(to) }], {
        duration: s === "corner" ? 520 : 900,
        easing: "cubic-bezier(.3,.7,.3,1)",
      });
    }
    pos.current = to;
    el.style.transform = tf(to);
  }, [targetFor]);

  // Place Zu on first paint and keep it in place on resize.
  useEffect(() => {
    moveZu("button", false);
    const onResize = () => moveZu(spot.current, false);
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, [moveZu]);

  // Soft cursor glow on glass panels.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest?.(".glass") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    addEventListener("pointermove", onMove);
    return () => removeEventListener("pointermove", onMove);
  }, []);

  // Close the phone sidebar with Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [messages]);

  const showModel = (cat: Category, isFast = fast) => {
    const m = isFast ? PREVIEW_MODELS[cat].fast : PREVIEW_MODELS[cat].best;
    setModelFade(true);
    setTimeout(() => { setModel(m); setModelFade(false); }, 250);
    return m;
  };

  // The signature "Try TAIZU AI" animation.
  const start = () => {
    setStarted(true);
    setMood("idle");
    const big = bigLogo.current, slot = logoSlot.current;
    const dock = () => setLogoDocked(true);
    if (big && slot && !still()) {
      const a = big.getBoundingClientRect(), b = slot.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const sc = b.width / a.width;
      big.animate(
        [{ transform: "none" }, { transform: "scale(1.22)", offset: 0.3 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})` }],
        { duration: 1200, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" },
      ).onfinish = dock;
    } else dock();
    setTimeout(() => moveZu("seat", true), still() ? 0 : 350);
  };

  const onType = (v: string) => {
    setInput(v);
    const s: Spot = v.trim() ? "corner" : "seat";
    if (s !== spot.current) moveZu(s, true);
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setInput("");
    moveZu("seat", true);
    const cat = detectCategory(text);
    const m = showModel(cat);
    setRole(ZU_ROLE[cat]);
    setMood("thinking");
    setMessages((list) => [...list, { id: nextId.current++, from: "user", text }]);

    setTimeout(() => {
      setMood("idle");
      const id = nextId.current++;
      const words = SAMPLE_REPLIES[cat].split(" ");
      setMessages((list) => [...list, { id, from: "taizu", text: "", model: m, streaming: true }]);
      let i = 0;
      const tick = setInterval(() => {
        i++;
        const done = i >= words.length;
        setMessages((list) => list.map((x) => (x.id === id ? { ...x, text: words.slice(0, i).join(" "), streaming: !done } : x)));
        if (done) {
          clearInterval(tick);
          setMood("done");
          setTimeout(() => { setMood("idle"); setRole("host"); setBusy(false); }, 1800);
        }
      }, 45);
    }, 1800);
  };

  const newChat = () => {
    setMenuOpen(false);
    setMessages([]);
    setMood("hello");
    setTimeout(() => setMood("idle"), 1600);
  };

  const setMode = (isFast: boolean) => {
    setFast(isFast);
    showModel("chat", isFast);
  };

  return (
    <>
      <div className="bg" />

      <section className={`landing ${logoDocked ? "gone" : ""}`} aria-hidden={started}>
        <div className="hero">
          <Logo ref={bigLogo} className="big-logo" aria-label="TAIZU" />
          <p style={{ opacity: started ? 0 : 1, transition: "opacity .3s" }}>One assistant. The right AI model for every question.</p>
          <button ref={tryBtn} className="btn try-btn" onClick={start} style={{ opacity: started ? 0 : 1, transition: "opacity .3s" }}>
            Try TAIZU AI
          </button>
        </div>
      </section>

      <div className={`app ${started ? "show" : ""}`}>
        <aside className={`sidebar glass ${menuOpen ? "open" : ""}`} aria-label="Sidebar">
          <div className="top">
            <Logo ref={logoSlot} weight={9} className={`logo-slot ${logoDocked ? "on" : ""}`} aria-hidden="true" />
            <b>TAIZU</b>
          </div>
          <button className="btn" onClick={newChat}><IconPlus />New chat</button>
          <label className="search">
            <IconSearch />
            <input placeholder="Search chats" aria-label="Search chats" />
          </label>
          <div className="grow">
            <div className="list">
              <div className="item"><IconChat /><span>Chat</span></div>
              <div className="item"><IconCode /><span>Code</span></div>
              <div className="item"><IconImage /><span>Image</span></div>
            </div>
            <div className="lbl">Folders</div>
            <div className="list">
              <div className="item"><IconFolder /><span>University</span></div>
              <div className="item"><IconFolder /><span>Ideas</span></div>
            </div>
            <div className="lbl">Recent · sample</div>
            <div className="list">
              {SAMPLE_CHATS.map((c, i) => (
                <div key={c} className={`item ${i === 0 ? "on" : ""}`}><IconChat /><span>{c}</span></div>
              ))}
            </div>
          </div>
          <div className="item"><IconSettings /><span>Settings</span></div>
          <button className="btn model-btn" aria-label="Active model">
            <span className="dot" />
            <span>
              <small>{fast ? "Fast" : "Best"}</small>
              <strong style={{ opacity: modelFade ? 0 : 1 }}>{model}</strong>
            </span>
          </button>
        </aside>

        <div className={`scrim ${menuOpen ? "on" : ""}`} onClick={() => setMenuOpen(false)} aria-hidden="true" />

        <section className="main" aria-label="Chat">
          <button className="ic glass menu" aria-label="Open sidebar" onClick={() => setMenuOpen((o) => !o)}><IconMenu /></button>
          <div className="thread" ref={thread}>
            {messages.length === 0 ? (
              <div className="hello"><h1>What can I help with?</h1><div>Ask anything, in any language.</div></div>
            ) : (
              messages.map((m) =>
                m.from === "user" ? (
                  <div key={m.id} className="msg u glass">{m.text}</div>
                ) : (
                  <div key={m.id} className="msg a">
                    <div className="badge"><span className="dot" />{m.model}</div>
                    <div>{m.text}{m.streaming && <span className="cursor" />}</div>
                  </div>
                ),
              )
            )}
          </div>
          <form className="bar glass" ref={bar} onSubmit={send}>
            <button type="button" className="ic" aria-label="Attach a file"><IconAttach /></button>
            <input
              id="msg"
              value={input}
              onChange={(e) => onType(e.target.value)}
              placeholder="Message TAIZU"
              aria-label="Message TAIZU"
              autoComplete="off"
            />
            <button type="button" className="ic" aria-label="Web search"><IconGlobe /></button>
            <button type="button" className="ic" aria-label="Voice input"><IconMic /></button>
            <div className="seg" role="group" aria-label="Mode">
              <button type="button" aria-pressed={!fast} onClick={() => setMode(false)}>Best</button>
              <button type="button" aria-pressed={fast} onClick={() => setMode(true)}>Fast</button>
            </div>
            <button type="submit" className="ic send" aria-label="Send"><IconSend /></button>
          </form>
        </section>
      </div>

      <Zu ref={zuWrap} mood={mood} role={role} className={`zu-wrap ${menuOpen ? "away" : ""}`} />
      <div className="tag">Preview · replies are samples</div>
    </>
  );
}
