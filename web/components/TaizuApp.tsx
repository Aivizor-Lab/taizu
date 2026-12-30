"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as Key } from "react";
import type { User } from "@supabase/supabase-js";
import Link from "./LensLink";
import { Logo } from "./Logo";
import Glide from "./Glide";
import Words from "./Words";
import Hello from "./Hello";
import LivingLine from "./LivingLine";
import Voice from "./Voice";
import ModeSheet, { type Mode } from "./ModeSheet";
import LanguagePicker from "./LanguagePicker";
import Ghosts from "./Ghosts";
import { answerLanguage, chooseAnswerLanguage, followAccount, onAnswerLanguage } from "@/lib/answer-language";
import Markdown from "./Markdown";
import Sources from "./Sources";
import { lockVault } from "@/lib/vault";
import { saveNext, savesDone } from "@/lib/saves";
import { alreadyKnown, factFromUser, splitMemory } from "@/lib/memory";
import Preview from "./Preview";
import { ThemeSwitch } from "./Theme";
import Canvas, { CANVAS_EVENT, CANVAS_SAVE_EVENT, CANVAS_SAVED_EVENT } from "./Canvas";
import { canSpeak, speak } from "@/lib/speech";
import { canRecord } from "@/lib/voice";
import Today from "./Today";
import { setLight } from "@/lib/light";
import { lensState, warmLens } from "@/lib/lens";
import { glassEdge } from "@/lib/glass";
import { scriptOf } from "@/lib/script";
import { fly, SOFT, standing, still, stretch, textWidth } from "@/lib/motion";
import { asksAbout, makeImage, shapeFor, wantsBackdrop, wantsChange, wantsEdit, wantsImage, GEN_TAG, type ImageSize } from "@/lib/images";

// Requests for a piece of writing to keep: these open in the Canvas when done.
const DOC_REQ = /\b(write|draft|create|prepare|make|compose)\b[^.?!]{0,40}\b(essay|letter|application|report|article|document|cv|resume|cover letter|proposal|blog post|speech|notes|assignment|story|summary|plan|contract)\b|\b(likh do|likhdo|likho|likh den|tayyar kar do)\b/i;
const wantsDocument = (text: string) => DOC_REQ.test(text);
import { splitSources, withSources, linkCitations, type Source } from "@/lib/sources";
import { ACCEPT, MAX_FILES, modelContent, parseStored, readFile, storedContent, type Attachment } from "@/lib/files";
import { Zu, type ZuMood, type ZuRole } from "./Zu";
import {
  IconAttach, IconChat, IconCode, IconGlobe, IconImage, IconShield, IconStop, IconNext, IconLanguage, IconCopy, IconRedo, IconSpeaker, IconGhost, IconSettings, IconDownload, IconSidebar, IconDoc,
  IconMenu, IconMic, IconPlus, IconSearch, IconSend, IconTrash, IconFolder, IconShare,
} from "./icons";
import { API_URL, streamChat, warmUp } from "@/lib/api";
import { PREVIEW_MODELS, SAMPLE_REPLIES, ZU_ROLE, detectCategory, type Category } from "@/lib/preview";
import {
  supabase, listConversations, loadMessages, createConversation, saveMessage, deleteConversation,
  updateMessage, listFolders, createFolder, loadSharedChat, CONTINUE_KEY, shareLinkKey, encryptOldData,
  saveTone, loadProfileSettings, saveMemoryEnabled, listMemories, addMemory, deleteMemory, clearMemories, type Memory, deleteMessage, noRoom, exportMyData, deleteMyAccount, TONES, type Tone, deleteFolder, moveConversation, setSharing,
  type Conversation, type Folder,
} from "@/lib/supabase";

type Msg = { id: string; from: "user" | "taizu"; text: string; model?: string; streaming?: boolean; safe?: boolean; failed?: boolean; final?: boolean; files?: Attachment[]; sources?: Source[]; searching?: boolean; noResults?: boolean; memoryNote?: string; image?: string; imageGone?: boolean; prompt?: string; source?: Attachment[]; cutout?: Attachment; shape?: ImageSize };
type Spot = "button" | "seat" | "corner";

// A saved message: user messages may carry files.
function fromStored(id: string, role: string, content: string, model?: string | null): Msg {
  if (role !== "user") {
    if (content.startsWith(GEN_TAG)) return { id, from: "taizu", text: "", model: model ?? undefined, imageGone: true, prompt: content.slice(GEN_TAG.length).trim() };
    const { text, sources } = splitSources(content);
    return { id, from: "taizu", text, model: model ?? undefined, sources };
  }
  const { text, files } = parseStored(content);
  return { id, from: "user", text, files };
}

const ZU_W = 150;
const ZU_H = (ZU_W * 470) / 400;
const CHAT_SCALE = 0.56;
const START_FLAG = "taizu-start";
const ZU_HIDDEN_KEY = "taizu-zu-hidden";
const SAFE_KEY = "taizu-safe-mode";
const SIDE_KEY = "taizu-sidebar-width";
const SIDE_MIN = 220, SIDE_MAX = 420, SIDE_DEFAULT = 272;
const SAFE_PREVIEW_MODEL = "gpt-oss-120b on Cloudflare"; // what Safe mode asks first (api/app/models.json)
// Visitors can try one message a day before signing in. It moves into their account when they do.
const GUEST_USED_KEY = "taizu-guest-day";
const GUEST_CHAT_KEY = "taizu-guest-chat";
const today = () => new Date().toDateString();
const guestUsed = () => { try { return localStorage.getItem(GUEST_USED_KEY) === today(); } catch { return false; } };
const SAFE_EVENT = "taizu-safe-change";
const WAKING = "Waking up TAIZU. The first answer can take up to a minute.";
const RESUMING = "The connection dropped. TAIZU is picking your answer up again.";
const waiting = (n: string) => n === WAKING || n === RESUMING; // these stay until the server answers
const NOT_SAVED = "This chat couldn't be saved. It is still shown here.";
const NO_ROOM = "Your account has no room for more messages, so this isn't saved. Delete old chats to make room.";
// Safe mode is remembered on this device.
const readSafe = () => { try { return localStorage.getItem(SAFE_KEY) === "1"; } catch { return false; } };
const subscribeSafe = (cb: () => void) => {
  window.addEventListener(SAFE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(SAFE_EVENT, cb); window.removeEventListener("storage", cb); };
};

export default function TaizuApp() {
  const [started, setStarted] = useState(false);
  const [logoDocked, setLogoDocked] = useState(false);
  const [mood, setMood] = useState<ZuMood>("hello");
  const [role, setRole] = useState<ZuRole>("host");
  const [fast, setFast] = useState(false);
  const safe = useSyncExternalStore(subscribeSafe, readSafe, () => false);
  const [model, setModel] = useState(PREVIEW_MODELS.chat.best);
  const [modelFade, setModelFade] = useState(false);
  const [leaving, setLeaving] = useState(false); // the notice is fading out
  const [input, setInput] = useState("");
  const [tall, setTall] = useState(false); // the message is longer than one line
  const lineRoom = useRef(0); // how wide one line of it can be between the buttons
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(() => supabase() === null);
  const [askSignIn, setAskSignIn] = useState(false);
  const [guestDone, setGuestDone] = useState(false); // the sign-in card explains why it appeared
  const [tone, setTone] = useState<Tone>("friendly");
  const [memoryOn, setMemoryOn] = useState(true);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [web, setWeb] = useState(false);
  const [section, setSection] = useState<"chat" | "code" | "image">("chat");
  const [imgSize, setImgSize] = useState<ImageSize>("square");
  // Zu dresses for the section: a developer in Code, an artist in Image.
  const homeRole: ZuRole = section === "code" ? "developer" : section === "image" ? "artist" : "host";
  // Desktop sidebar: width can be dragged (remembered on this device) and the sidebar can be hidden.
  const [sideW, setSideW] = useState(() => {
    try { const v = Number(localStorage.getItem(SIDE_KEY)); return v >= SIDE_MIN && v <= SIDE_MAX ? v : SIDE_DEFAULT; } catch { return SIDE_DEFAULT; }
  });
  const [sideHidden, setSideHidden] = useState(false);
  const resizing = useRef(false);
  const [reading, setReading] = useState(false);
  const [dropping, setDropping] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [temp, setTemp] = useState(false); // temporary chat: never saved
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteText, setDeleteText] = useState<string | null>(null); // null: the delete box is closed
  const [deleting, setDeleting] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false); // the voice is on its way
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const stopSpeak = useRef<(() => void) | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [chats, setChats] = useState<Conversation[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [sheetUp, setSheetUp] = useState(false); // the mode sheet is on screen, maybe on its way out
  const language = useSyncExternalStore(onAnswerLanguage, answerLanguage, () => "");
  const [langOpen, setLangOpen] = useState(false); // the language list in Settings
  // Where each answer on screen is saved, so Canvas edits can be saved too.
  const savedAs = useRef(new Map<string, { chat: string; row: string; sources?: Source[] }>());
  const spoken = useRef<{ text: string; language: string } | null>(null); // the last voice note and its language, until it is sent
  const goesOut = useRef(false); // it should be sent without another tap
  const [notice, setNotice] = useState("");
  const [opening, setOpening] = useState(false); // a saved chat is coming into focus
  const [pawsOn, setPawsOn] = useState(false);
  const [clipH, setClipH] = useState<number | null>(null);
  const [pawPos, setPawPos] = useState({ x: -200, y: -200 });
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folderView, setFolderView] = useState<string | null>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [moveFor, setMoveFor] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Drag a chat onto a folder (mouse: drag; touch: press and hold, then drag)
  const [drag, setDrag] = useState<{ id: string; title: string; x: number; y: number } | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const dragRef = useRef<{ id: string; title: string; sx: number; sy: number; touch: boolean; live: boolean; timer: number } | null>(null);
  const justDragged = useRef(false);

  const tryBtn = useRef<HTMLButtonElement>(null);
  const bigLogo = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLFormElement>(null);
  const voiceCard = useRef<HTMLDivElement>(null);
  const sentFrom = useRef<{ box: DOMRect; last: number } | null>(null);
  const zuWrap = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const spot = useRef<Spot>("button");
  const pos = useRef({ x: 0, y: 0, s: 1 });
  const localId = useRef(1);
  const startedRef = useRef(false);
  const hiddenRef = useRef(false);

  const hasBackend = supabase() !== null;
  const newLocalId = () => `local-${localId.current++}`;

  // What Zu sits on: the chat bar, or the voice card in its place. While the bar grows, this is where it will stand.
  const barH = useRef(0);
  const shelf = useCallback(() => {
    if (voiceCard.current) return standing(voiceCard.current);
    const r = bar.current && standing(bar.current);
    return r && barH.current ? new DOMRect(r.x, r.bottom - barH.current, r.width, barH.current) : r;
  }, []);

  // Where Zu should sit for the current spot.
  const targetFor = useCallback((s: Spot) => {
    if (s === "button" && tryBtn.current) {
      const r = tryBtn.current.getBoundingClientRect();
      return { x: r.left + r.width / 2 - ZU_W / 2, y: r.top - ZU_H + 16, s: 1 };
    }
    const r = shelf();
    if (r) {
      const x = s === "corner" ? r.right - ZU_W * CHAT_SCALE - 6 : r.left + r.width * 0.5 - (ZU_W * CHAT_SCALE) / 2;
      return { x, y: r.top - ZU_H * CHAT_SCALE + 12, s: CHAT_SCALE };
    }
    return pos.current;
  }, [shelf]);

  // Move Zu, with a little hop when asked.
  const moveZu = useCallback((s: Spot, hopIn: boolean, slide = false) => {
    let hop = hopIn;
    const el = zuWrap.current;
    if (!el) return;
    spot.current = s;
    const from = pos.current;
    const seat = targetFor(s);
    // While Zu hides behind the chat bar, keep him just below its top edge.
    const to = hiddenRef.current ? { ...seat, y: seat.y + ZU_H * seat.s + 20 } : seat;
    if (hiddenRef.current) hop = false;
    const tf = (p: { x: number; y: number; s: number }) => `translate(${p.x}px,${p.y}px) scale(${p.s})`;
    if (hop && !still()) {
      const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - (s === "corner" ? 40 : 110), s: (from.s + to.s) / 2 };
      el.animate([{ transform: tf(from) }, { transform: tf(mid), offset: 0.45 }, { transform: tf(to) }], {
        duration: s === "corner" ? 520 : 900,
        easing: "cubic-bezier(.3,.7,.3,1)",
      });
    } else if (slide && !still()) el.animate([{ transform: tf(from) }, { transform: tf(to) }], { duration: 300, easing: SOFT });
    pos.current = to;
    el.style.transform = tf(to);
  }, [targetFor]);

  // The paws sit on the middle of the chat bar's top edge.
  const placePaws = useCallback(() => {
    const r = shelf();
    if (!r) return;
    setPawPos({ x: r.left + r.width / 2 - 42, y: r.top - 20 });
    if (hiddenRef.current) setClipH(r.top);
  }, [shelf]);

  // Tap Zu: he slides down behind the chat bar and leaves his paws on the edge.
  const hideZu = useCallback(() => {
    const el = zuWrap.current, r = shelf();
    if (!el || !r || hiddenRef.current) return;
    hiddenRef.current = true;
    try { localStorage.setItem(ZU_HIDDEN_KEY, "1"); } catch {}
    setClipH(r.top);
    placePaws();
    const from = pos.current;
    const to = { ...from, y: from.y + ZU_H * from.s + 20 };
    const tf = (p: { x: number; y: number; s: number }) => `translate(${p.x}px,${p.y}px) scale(${p.s})`;
    if (!still()) el.animate([{ transform: tf(from) }, { transform: tf({ ...from, y: from.y - 10 }), offset: 0.25 }, { transform: tf(to) }], { duration: 480, easing: "cubic-bezier(.5,0,.8,.4)" });
    pos.current = to;
    el.style.transform = tf(to);
    setTimeout(() => setPawsOn(true), still() ? 0 : 380);
  }, [placePaws, shelf]);

  // Tap the paws: Zu climbs back up.
  const showZu = useCallback(() => {
    const el = zuWrap.current;
    if (!el || !hiddenRef.current) return;
    hiddenRef.current = false;
    try { localStorage.removeItem(ZU_HIDDEN_KEY); } catch {}
    setPawsOn(false);
    const from = pos.current;
    const to = targetFor(spot.current);
    const tf = (p: { x: number; y: number; s: number }) => `translate(${p.x}px,${p.y}px) scale(${p.s})`;
    const done = () => setClipH(null);
    if (!still()) {
      el.animate([{ transform: tf(from) }, { transform: tf({ ...to, y: to.y - 34 }), offset: 0.6 }, { transform: tf(to) }], { duration: 650, easing: "cubic-bezier(.3,.7,.3,1)" }).onfinish = done;
    } else done();
    pos.current = to;
    el.style.transform = tf(to);
    setMood("hello");
    setTimeout(() => setMood((m) => (m === "hello" ? "idle" : m)), 1500);
  }, [targetFor]);

  const refreshChats = useCallback(async () => {
    try {
      const [c, f] = await Promise.all([listConversations(), listFolders()]);
      setChats(c);
      setFolders(f);
    } catch { setNotice("Couldn't load your chats. Check your connection."); }
  }, []);

  // Copy a shared chat into this account so the user can keep talking.
  const continueShared = useCallback(async (token: string) => {
    try {
      const rows = await loadSharedChat(token);
      if (!rows.length) { setNotice("That shared chat isn't available any more."); return; }
      const c = await createConversation(rows[0].title);
      const ids: string[] = [];
      for (const r of rows) ids.push(await saveMessage(c.id, { role: r.role, content: r.content, model: r.model ?? undefined }));
      const copied = rows.map((r, i) => fromStored(ids[i], r.role, r.content, r.model));
      for (const m of copied) savedAs.current.set(m.id, { chat: c.id, row: m.id, sources: m.sources });
      setActiveChat(c.id);
      setMessages(copied);
      setNotice("This chat is now in your account. Continue below.");
      const [list, f] = await Promise.all([listConversations(), listFolders()]);
      setChats(list);
      setFolders(f);
    } catch {
      setNotice("Couldn't copy this chat. Please try again.");
    }
  }, []);

  // "Try TAIZU AI": you fly through the glasses (lib/light.ts), and the button stretches into the chat bar.
  const enterApp = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const from = tryBtn.current?.getBoundingClientRect();
    setStarted(true);
    setAskSignIn(false);
    setMood("idle");
    if (from && bar.current && !still()) stretch(from, bar.current);
    setTimeout(() => setLogoDocked(true), still() ? 0 : 750);
    setTimeout(() => moveZu("seat", true), still() ? 0 : 350);
    let wantsHidden = false;
    try { wantsHidden = localStorage.getItem(ZU_HIDDEN_KEY) === "1"; } catch {}
    if (wantsHidden) setTimeout(hideZu, still() ? 0 : 1500);
  }, [moveZu, hideZu]);

  // The light behind everything: glass on the home page, large quiet rims in the app.
  const inChat = messages.length > 0;
  useEffect(() => {
    const place = () => {
      const r = shelf();
      setLight({ hero: started ? null : bigLogo.current?.getBoundingClientRect() ?? null, seat: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null, section: started ? section : "chat", calm: started && inChat ? 1 : 0, busy: started && busy });
    };
    place();
    window.addEventListener("resize", place);
    // The headline's typeface arrives a moment later and moves the glasses a little.
    const hero = new ResizeObserver(place);
    if (!started && bigLogo.current?.parentElement) hero.observe(bigLogo.current.parentElement);
    return () => { window.removeEventListener("resize", place); hero.disconnect(); };
  }, [started, section, inChat, busy, shelf]);

  // The free server sleeps when idle. Wake it while the visitor is still on the home page, not when they press Try.
  useEffect(() => { warmUp(); }, []);
  useEffect(() => { const t = setTimeout(warmLens, 1500); return () => clearTimeout(t); }, []);

  // The chat bar and the first button are real glass: what slides under their edge bends.
  useEffect(() => {
    const off = [bar.current && glassEdge(bar.current, 22, 54, 10), tryBtn.current && glassEdge(tryBtn.current, 24, 70, 5)];
    return () => off.forEach((f) => f && f());
  }, []);

  // Place Zu on first paint and keep it in place on resize.
  useEffect(() => {
    moveZu("button", false);
    const onResize = () => { moveZu(spot.current, false); placePaws(); };
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, [moveZu, placePaws]);

  // The message tried before signing in becomes the first chat in the account.
  const keepGuestChat = useCallback(async () => {
    let saved: { chat: { role: "user" | "assistant"; text: string; model?: string }[]; draft: string } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(GUEST_CHAT_KEY) ?? "null");
      sessionStorage.removeItem(GUEST_CHAT_KEY);
    } catch {}
    if (!saved) return false;
    if (saved.draft) setInput(saved.draft);
    if (!saved.chat.length) return false;
    try {
      const c = await createConversation(saved.chat[0].text);
      const list: Msg[] = [];
      for (const m of saved.chat) {
        const row = await saveMessage(c.id, { role: m.role, content: m.text, model: m.model });
        if (m.role === "assistant") savedAs.current.set(row, { chat: c.id, row });
        list.push({ id: row, from: m.role === "user" ? "user" : "taizu", text: m.text, model: m.model });
      }
      setActiveChat(c.id);
      setMessages(list);
      await refreshChats();
    } catch { setNotice("Your first message couldn't be saved to your account."); }
    return true;
  }, [refreshChats]);

  // Sign-in state. Coming back from Google, go straight into the app.
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    const apply = (u: User | null) => {
      setUser(u);
      setAuthReady(true);
      let token: string | null = null;
      try { token = sessionStorage.getItem(CONTINUE_KEY); } catch {}
      if (u) {
        warmUp();
        followAccount(u.user_metadata?.answer_language);
        loadProfileSettings(u.id).then((p) => { setTone(p.tone); setMemoryOn(p.memoryOn); }).catch(() => {});
        listMemories().then(setMemories).catch(() => {});
        encryptOldData().catch(() => {}); // picks up where it stopped at the next visit
        let flagged = false;
        try { flagged = sessionStorage.getItem(START_FLAG) === "1"; sessionStorage.removeItem(START_FLAG); } catch {}
        if (token) {
          try { sessionStorage.removeItem(CONTINUE_KEY); } catch {}
          setContinuing(false);
          setTimeout(enterApp, 300);
          continueShared(token).catch(() => {});
        } else {
          keepGuestChat().then((kept) => { if (!kept) refreshChats(); });
          if (flagged) setTimeout(enterApp, 300);
        }
      } else if (token) {
        setContinuing(true);
        setAskSignIn(true);
      }
    };
    sb.auth.getSession().then(({ data }) => apply(data.session?.user ?? null));
    const { data } = sb.auth.onAuthStateChange((e, session) => { if (e !== "USER_UPDATED") apply(session?.user ?? null); });
    return () => data.subscription.unsubscribe();
  }, [enterApp, refreshChats, continueShared, keepGuestChat]);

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

  // Close the phone sidebar and menus with Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenuOpen(false); setAccountOpen(false); setModeOpen(false); setAskSignIn(false); setMoveFor(null); setShareOpen(false); setAddingFolder(false); setSettingsOpen(false); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  // Follow new text only while the reader is at the bottom. Scrolling up stops following;
  // coming back to the bottom (or the ↓ button) starts it again.
  const stick = useRef(true);
  const [readingUp, setReadingUp] = useState(false); // scrolled up: Zu steps aside so he never covers the text
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const toEnd = useCallback((smooth = false) => {
    const t = thread.current;
    if (t) t.scrollTo({ top: t.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);
  const keepEnd = useCallback(() => { if (stick.current) toEnd(); }, [toEnd]);
  useEffect(() => {
    const t = thread.current;
    if (!t) return;
    let leftAt = 0;
    let lastTop = t.scrollTop;
    let lastHeight = t.scrollHeight;
    const leave = () => { stick.current = false; leftAt = performance.now(); };
    const onWheel = (e: WheelEvent) => { if (e.deltaY < 0) leave(); };
    const onKey = (e: KeyboardEvent) => { if (["ArrowUp", "PageUp", "Home"].includes(e.key)) leave(); };
    const onScroll = () => {
      const gap = t.scrollHeight - t.scrollTop - t.clientHeight;
      const top = t.scrollTop;
      // Moving up (also by dragging the scrollbar) stops following. Only moving down to the end resumes it,
      // and not right after an upward move: late scroll events would otherwise pull the reader back.
      if (top < lastTop - 2 && t.scrollHeight >= lastHeight) leave();
      else if (top > lastTop && gap < 40 && performance.now() - leftAt > 150) stick.current = true;
      lastTop = top;
      lastHeight = t.scrollHeight;
      setAwayFromEnd(gap > 160);
      setReadingUp(gap > 24);
    };
    const onScrollEnd = () => {
      if (t.scrollHeight - t.scrollTop - t.clientHeight < 4) stick.current = true;
    };
    t.addEventListener("wheel", onWheel, { passive: true });
    t.addEventListener("touchmove", leave, { passive: true });
    t.addEventListener("keydown", onKey);
    t.addEventListener("scroll", onScroll, { passive: true });
    t.addEventListener("scrollend", onScrollEnd);
    // A panel opened beside the chat, or the window changed: the text wraps differently now.
    const onResize = () => requestAnimationFrame(() => {
      if (stick.current) t.scrollTo({ top: t.scrollHeight, behavior: "instant" });
      lastTop = t.scrollTop;
      lastHeight = t.scrollHeight;
      onScroll();
    });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      t.removeEventListener("wheel", onWheel);
      t.removeEventListener("touchmove", leave);
      t.removeEventListener("keydown", onKey);
      t.removeEventListener("scroll", onScroll);
      t.removeEventListener("scrollend", onScrollEnd);
    };
  }, [started]);
  // While an answer grows (it is revealed a little every frame), keep the end in view if following.
  useEffect(() => {
    let raf = 0;
    let quietSince = performance.now();
    // The model can finish before its text is fully revealed, so keep going until typing is really over.
    const tick = () => {
      if (stick.current) toEnd();
      const now = performance.now();
      if (busy || thread.current?.querySelector(".typing")) quietSince = now;
      if (now - quietSince < 800) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [busy, toEnd]);
  useEffect(() => { if (stick.current) toEnd(); }, [messages, toEnd]);
  // A chat that fits the screen sends no scroll event, so look once after it is shown.
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const t = thread.current;
      if (t) setReadingUp(t.scrollHeight - t.scrollTop - t.clientHeight > 24);
    });
    return () => cancelAnimationFrame(raf);
  }, [messages]);

  const showModel = (cat: Category, isFast = fast) => {
    const m = isFast ? PREVIEW_MODELS[cat].fast : PREVIEW_MODELS[cat].best;
    setModelFade(true);
    setTimeout(() => { setModel(m); setModelFade(false); }, 250);
    return m;
  };

  // Notices leave by themselves, or with OK.
  useEffect(() => {
    if (!notice || waiting(notice)) return;
    const t = setTimeout(() => setLeaving(true), Math.max(5000, notice.length * 65));
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => { setNotice(""); setLeaving(false); }, still() ? 0 : 280);
    return () => clearTimeout(t);
  }, [leaving]);

  const onTry = () => {
    if (!user) warmUp();
    enterApp();
  };

  const signInWithGoogle = async () => {
    const sb = supabase();
    if (!sb) return;
    try {
      sessionStorage.setItem(START_FLAG, "1");
      const chat = temp ? [] : messages.filter((m) => m.text && !m.failed).map((m) => ({ role: m.from === "user" ? "user" : "assistant", text: m.text, model: m.model }));
      if (chat.length || input.trim()) sessionStorage.setItem(GUEST_CHAT_KEY, JSON.stringify({ chat, draft: input.trim() }));
    } catch {}
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setNotice("Google sign-in didn't start. Please try again.");
  };

  const signOut = async () => {
    lockVault();
    await supabase()?.auth.signOut();
    setAccountOpen(false);
    setChats([]);
    setMessages([]);
    setActiveChat(null);
    location.reload();
  };

  const removeAccount = async () => {
    setDeleting(true);
    try {
      await deleteMyAccount();
      location.replace("/");
    } catch {
      setDeleting(false);
      setSettingsOpen(false);
      setDeleteText(null);
      setNotice("Your account couldn't be deleted. Nothing was removed. Please try again.");
    }
  };

  const toggleSafe = () => {
    const on = !safe;
    if (on) setWeb(false);
    try { localStorage.setItem(SAFE_KEY, on ? "1" : "0"); } catch {}
    window.dispatchEvent(new Event(SAFE_EVENT));
    setNotice(on
      ? "Safe mode is on. Your chat goes only to Cloudflare, or to Groq as a backup. Their terms say they don't train on it."
      : "Safe mode is off. TAIZU uses the best available model for each question.");
    if (on) { setModelFade(true); setTimeout(() => { setModel(SAFE_PREVIEW_MODEL); setModelFade(false); }, 250); }
    else showModel("chat");
  };

  // One line sits between the buttons. A longer message gets the full width, with the buttons below it.
  const onType = (v: string) => {
    setInput(v);
    const el = document.getElementById("msg") as HTMLTextAreaElement | null;
    setTall((was) => (v.includes("\n") ? true : !v ? false : el ? textWidth(el, v) > (was ? lineRoom.current : (lineRoom.current = el.clientWidth - 20)) : was));
    const s: Spot = v.trim() ? "corner" : "seat";
    if (s !== spot.current) moveZu(s, true);
  };

  const guest = Boolean(API_URL) && !user;
  const needAccount = () => { setGuestDone(true); setAskSignIn(true); };

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (busy) { stopRef.current?.(); return; }
    if (reading) return;
    const text = input.trim();
    if (!text && !files.length) return;
    if (guest && (guestUsed() || messages.length > 0 || section === "image" || wantsImage(text))) { needAccount(); return; }
    const last = thread.current?.lastElementChild;
    if (bar.current && !still()) sentFrom.current = { box: bar.current.getBoundingClientRect(), last: last?.classList.contains("msg") ? last.getBoundingClientRect().top : 0 };
    setInput("");
    setTall(false);
    setNotice((n) => (waiting(n) ? n : ""));
    stick.current = true;
    const sent = files;
    setFiles([]);
    requestAnimationFrame(() => { moveZu("seat", true); placePaws(); });
    ask(text, false, sent);
  };

  // Enter sends, Shift + Enter makes a new line. On a phone's keyboard Enter always makes a new line, and the arrow sends.
  const onKey = (e: Key<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.altKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    e.preventDefault();
    if (!busy) bar.current?.requestSubmit();
  };

  // The bar grows upwards with the message. Zu and the space under the chat follow it.
  const growing = useRef<Animation | null>(null);
  const fitBar = useCallback((smooth: boolean) => {
    const b = bar.current;
    if (!b) return;
    const last = barH.current, seen = growing.current?.playState === "running" ? b.offsetHeight : last;
    growing.current?.cancel();
    growing.current = null;
    const now = barH.current = b.offsetHeight;
    b.parentElement?.style.setProperty("--bar-more", `${Math.max(0, now - 64)}px`);
    if (!last || !startedRef.current) return;
    if (now !== last) {
      moveZu(spot.current, false, smooth);
      placePaws();
      if (stick.current) toEnd();
    }
    if (smooth && seen !== now && !still()) growing.current = b.animate([{ height: `${seen}px` }, { height: `${now}px` }], { duration: 300, easing: SOFT });
  }, [moveZu, placePaws, toEnd]);
  useLayoutEffect(() => fitBar(true), [fitBar, input, tall, files, reading, section, safe]);
  useEffect(() => {
    const fit = () => fitBar(false);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fitBar]);

  // The new message flies from the bar to its place.
  useLayoutEffect(() => {
    const from = sentFrom.current, list = thread.current;
    if (!from || !list) return;
    const mine = list.querySelectorAll<HTMLElement>(":scope > .msg.u"), bubble = mine[mine.length - 1];
    if (!bubble) return;
    sentFrom.current = null;
    toEnd();
    const before = bubble.previousElementSibling;
    fly(from.box, bubble, before && from.last ? from.last - before.getBoundingClientRect().top : 0);
  }, [messages, toEnd]);

  const addFiles = async (list: FileList | File[]) => {
    const picked = Array.from(list);
    if (!picked.length) return;
    if (guest) { needAccount(); return; }
    if (files.length + picked.length > MAX_FILES) { setNotice(`You can attach up to ${MAX_FILES} files at a time.`); return; }
    setReading(true);
    const ok: Attachment[] = [];
    for (const f of picked) {
      try { ok.push(await readFile(f)); }
      catch (err) { setNotice(err instanceof Error ? err.message : `Couldn't read ${f.name}.`); }
    }
    setFiles((cur) => [...cur, ...ok]);
    setReading(false);
  };

  const removeFile = (id: string) => {
    setFiles((cur) => cur.filter((f) => f.id !== id));
  };

  // Saves a question, with a new chat around it if it is the first. The ids are made here, so a step that is tried again saves nothing twice.
  const keepQuestion = (text: string, again: boolean, old: Msg | undefined, attached: Attachment[], category: string, mode: string) => {
    const isNew = !activeChat && !again;
    const chatId = activeChat ?? (isNew ? crypto.randomUUID() : null);
    if (!chatId) return { chatId, saved: Promise.resolve() };
    const title = text || attached[0]?.name || "New chat", row = crypto.randomUUID();
    if (isNew) {
      setActiveChat(chatId);
      setChats((list) => [{ id: chatId, title: title.replace(/\s+/g, " ").slice(0, 60), updated_at: new Date().toISOString(), folder_id: folderView, share_token: null }, ...list]);
    }
    const saved = saveNext(async () => {
      const replaced = old && savedAs.current.get(old.id)?.row;
      if (again) return replaced ? deleteMessage(replaced) : undefined;
      if (isNew) await createConversation(title, folderView, chatId);
      await saveMessage(chatId, { role: "user", content: storedContent(text, attached), category, mode }, row);
    });
    saved.catch((e) => {
      setNotice(noRoom(e) ? NO_ROOM : "This message couldn't be saved. It is still shown here.");
      if (!isNew) return;
      setChats((list) => list.filter((c) => c.id !== chatId)); // the chat doesn't exist: the next message starts one
      setActiveChat((now) => (now === chatId ? null : now));
    });
    return { chatId, saved };
  };

  // Asks TAIZU. With again=true, the last answer is replaced (Regenerate), or a question without an answer gets one.
  const ask = async (text: string, again: boolean, attached: Attachment[] = []) => {
    const old = again && messages[messages.length - 1]?.from === "taizu" ? messages[messages.length - 1] : undefined;
    if (API_URL && user && section !== "code") {
      const pics = attached.filter((f) => f.kind === "image" && f.dataUrl);
      // A picture came with the message: change it, unless the user asks something about it.
      if (pics.length && pics.length === attached.length && (wantsEdit(text) || (section === "image" && !asksAbout(text)))) return paint(text, again, pics);
      if (!attached.length) {
        // "Make it darker" after a picture changes that picture. A cut-out goes back in untouched.
        const made = again ? undefined : messages[messages.length - 1];
        if (made?.image && wantsChange(text)) {
          return paint(text, false, [made.cutout && wantsBackdrop(text) ? made.cutout : { id: made.id, kind: "image", name: "TAIZU picture", dataUrl: made.image }], true);
        }
        if (section === "image" || wantsImage(text)) return paint(text, again);
      }
    }
    setBusy(true);
    const hasImage = attached.some((f) => f.kind === "image");
    const cat: Category = hasImage ? "research" : section === "code" ? "code" : detectCategory(text);
    const m = safe ? SAFE_PREVIEW_MODEL : showModel(cat);
    const mode = fast && !safe ? "fast" : "best"; // Safe mode has no Best or Fast inside it
    setRole(ZU_ROLE[cat]);
    setMood("thinking");
    const base = old ? messages.slice(0, -1) : messages;
    const userMsg: Msg = { id: newLocalId(), from: "user", text, files: attached.length ? attached : undefined };
    const turn = again ? base : [...base, userMsg];
    const heard = spoken.current && text.includes(spoken.current.text) ? spoken.current.language : undefined;
    spoken.current = null;
    const id = newLocalId();
    const patch = (p: Partial<Msg>) => setMessages((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)));
    setMessages([...turn, { id, from: "taizu", text: "", streaming: true, safe }]);

    // Save to the user's account (never for a temporary chat).
    const saving = Boolean(user) && !temp;
    const { chatId, saved } = saving ? keepQuestion(text, again, old, attached, hasImage ? "vision" : cat, mode) : { chatId: null, saved: Promise.resolve() };

    const finish = (reply: string, usedModel: string, failed = false, sources?: Source[], shownAs?: string) => {
      stopRef.current = null;
      setMood(failed ? "failed" : "done");
      if (!failed && chatId && reply) {
        const row = crypto.randomUUID();
        saveNext(() => saved.then(() => saveMessage(chatId, { role: "assistant", content: withSources(reply, sources), model: usedModel, category: cat, mode }, row)))
          .then(() => { if (shownAs) savedAs.current.set(shownAs, { chat: chatId, row, sources }); return refreshChats(); })
          .catch((e) => setNotice(noRoom(e) ? NO_ROOM : NOT_SAVED));
      }
      setBusy(false);
      setTimeout(() => { setMood("idle"); setRole(homeRole); }, 1800);
    };

    // Real answers from the Smart Router.
    if (API_URL) {
      const usable = turn.filter((x) => (x.text || x.files?.length) && !x.failed).slice(-30);
      const history = usable.map((x, i) => ({
        role: x.from === "user" ? ("user" as const) : ("assistant" as const),
        // Pictures go only with the newest message; earlier ones are described by name.
        content: x.from === "user"
          ? modelContent(x.text, (x.files ?? []).map((f) => (i === usable.length - 1 ? f : { ...f, dataUrl: undefined })))
          : x.text,
      }));
      let reply = "", used = "", final = false;
      let found: Source[] | undefined;
      const remember = memoryOn && !temp && !guest;
      const ctrl = new AbortController();
      stopRef.current = () => ctrl.abort();
      try {
        await streamChat({ messages: history, mode, safe, tone, language: language || undefined, web: web && !safe && !guest, section, heard, memory: remember ? memories.slice(0, 60).map((x) => x.content) : [], memory_on: remember }, (ev) => {
          setNotice((n) => (waiting(n) ? "" : n));
          if (ev.type === "searching") patch({ searching: true });
          else if (ev.type === "again") { reply = ""; found = undefined; patch({ text: "", sources: undefined, searching: false, noResults: false }); }
          else if (ev.type === "sources") { found = ev.sources; patch({ sources: ev.sources, searching: false, noResults: web && !ev.sources.length }); }
          else if (ev.type === "notice") { patch({ searching: false }); setNotice(ev.message); }
          else if (ev.type === "category") setRole(ZU_ROLE[(ev.category in ZU_ROLE ? ev.category : "chat") as Category]);
          else if (ev.type === "model" || ev.type === "switch") {
            // In Safe mode it matters who runs the model, so the badge says it.
            const shown = ev.host ? `${ev.model} on ${ev.host}` : ev.model;
            used = shown;
            patch({ model: shown });
            setModelFade(true);
            setTimeout(() => { setModel(shown); setModelFade(false); }, 250);
          } else if (ev.type === "delta") {
            if (!reply) setMood("idle");
            reply += ev.text;
            patch({ text: splitMemory(reply).text });
          } else if (ev.type === "error") {
            final = Boolean(ev.final);
            patch({ text: reply || ev.message, failed: !reply, final, searching: false });
          }
        }, (midway) => setNotice(midway ? RESUMING : WAKING), ctrl.signal);
      } catch {
        setNotice((n) => (waiting(n) ? "" : n));
        if (ctrl.signal.aborted) {
          if (!reply) patch({ text: "Stopped.", failed: true });
        } else if (!reply) {
          patch({ text: "TAIZU couldn't reach the server. Check your connection and try again.", failed: true });
        }
      }
      patch({ streaming: false, searching: false });
      const mem = splitMemory(reply);
      reply = mem.text;
      if (reply) patch({ text: reply }); // otherwise the reason why there is none stays
      // A web page or a file could contain "remember that…". With one of them in the chat, only the user's own words count.
      const foreign = Boolean(found?.length) || usable.some((x) => x.files?.length || x.sources?.length);
      const fact = remember && reply ? (foreign ? undefined : mem.fact) ?? factFromUser(text) : undefined;
      if (fact && !alreadyKnown(fact, memories.map((x) => x.content))) {
        addMemory(fact)
          .then((m) => { setMemories((list) => [m, ...list]); patch({ memoryNote: m.content }); })
          .catch(() => setNotice("TAIZU couldn't save this to memory. Please try again."));
      }
      finish(reply, used, !reply, found, id);
      if (guest && reply) { try { localStorage.setItem(GUEST_USED_KEY, today()); } catch {} }
      else if (guest && final) needAccount();
      if (reply.length > 400 && wantsDocument(text)) openCanvas({ id, from: "taizu", text: reply });
      return;
    }

    // Preview answers (no backend yet, or signed out).
    const wait = setTimeout(() => {
      setMood("idle");
      const reply = SAMPLE_REPLIES[cat];
      const words = reply.split(" ");
      const shown = safe ? SAFE_PREVIEW_MODEL : m;
      patch({ model: shown });
      let i = 0;
      const tick = setInterval(() => {
        i++;
        const done = i >= words.length;
        patch({ text: words.slice(0, i).join(" "), streaming: !done });
        if (done) {
          clearInterval(tick);
          finish(reply, shown);
        }
      }, 45);
      stopRef.current = () => {
        clearInterval(tick);
        patch({ streaming: false });
        finish(words.slice(0, i).join(" "), shown, i === 0);
      };
    }, 1800);
    stopRef.current = () => { clearTimeout(wait); patch({ text: "Stopped.", failed: true, streaming: false }); finish("", m, true); };
  };

  // Makes a picture. Pictures are shown here and can be downloaded; they are not stored on TAIZU's servers.
  // With pictures in "from", those are changed instead; followUp means they came from TAIZU's last answer, not from the user.
  const paint = async (text: string, again: boolean, from: Attachment[] = [], followUp = false) => {
    setBusy(true);
    setRole("artist");
    setMood("thinking");
    const old = again && messages[messages.length - 1]?.from === "taizu" ? messages[messages.length - 1] : undefined;
    const base = old ? messages.slice(0, -1) : messages;
    const given = followUp ? [] : from;
    const userMsg: Msg = { id: newLocalId(), from: "user", text, files: given.length ? given : undefined };
    const id = newLocalId();
    const shape = section === "image" && !from.length ? imgSize : shapeFor(text, section === "image" ? imgSize : "square");
    setMessages([...(again ? base : [...base, userMsg]), { id, from: "taizu", text: "", streaming: true, model: PREVIEW_MODELS.image.best, prompt: text, shape, source: from.length ? from : undefined }]);
    const { chatId, saved } = temp ? { chatId: null, saved: Promise.resolve() } : keepQuestion(text, again, old, given, "image", "best");
    const patch = (p: Partial<Msg>) => setMessages((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)));
    showModel("image");
    try {
      const out = await makeImage(text, shape, from, safe);
      patch({ image: out.image, cutout: out.cutout, model: out.model, streaming: false });
      setModel(out.model);
      setMood("done");
      if (chatId) {
        const row = crypto.randomUUID();
        saveNext(() => saved.then(() => saveMessage(chatId, { role: "assistant", content: `${GEN_TAG} ${text}`, model: out.model, category: "image", mode: "best" }, row)))
          .then(() => { savedAs.current.set(id, { chat: chatId, row }); return refreshChats(); }).catch(() => {});
      }
    } catch (e) {
      patch({ text: e instanceof Error ? e.message : "Couldn't make the image.", failed: true, final: (e as { final?: boolean }).final, streaming: false, model: undefined });
      setMood("failed");
    }
    setBusy(false);
    setTimeout(() => { setMood("idle"); setRole(homeRole); }, 1800);
  };

  const downloadImage = (m: Msg) => {
    if (!m.image) return;
    const a = document.createElement("a");
    a.href = m.image;
    a.download = `taizu-${(m.prompt ?? "image").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.${m.image.startsWith("data:image/png") ? "png" : "jpg"}`;
    a.click();
  };

  useEffect(() => {
    const timers = new Map<string, number>();
    const save = (e: Event) => {
      const { id, text } = (e as CustomEvent<{ id: string; text: string }>).detail;
      setMessages((list) => list.map((x) => (x.id === id ? { ...x, text } : x)));
      // Save to the account shortly after typing stops. Temporary chats have no saved row, so nothing is saved.
      clearTimeout(timers.get(id));
      timers.set(id, window.setTimeout(() => {
        const at = savedAs.current.get(id);
        if (!at) return;
        updateMessage(at.chat, at.row, withSources(text, at.sources))
          .then(() => window.dispatchEvent(new Event(CANVAS_SAVED_EVENT)))
          .catch(() => setNotice("Your edit couldn't be saved. Download it as Word or PDF to keep it."));
      }, 900));
    };
    window.addEventListener(CANVAS_SAVE_EVENT, save);
    return () => window.removeEventListener(CANVAS_SAVE_EVENT, save);
  }, []);

  const openCanvas = (m: Msg) => window.dispatchEvent(new CustomEvent(CANVAS_EVENT, { detail: { id: m.id, text: m.text } }));

  const regenerate = () => {
    if (busy) return;
    const lastUser = [...messages].reverse().find((x) => x.from === "user");
    const lastAnswer = messages[messages.length - 1];
    if (guest && !lastAnswer?.failed) needAccount();
    else if (lastUser && lastAnswer?.from === "taizu" && (lastAnswer.image || lastAnswer.imageGone || lastAnswer.prompt)) {
      const from = lastAnswer.source ?? lastUser.files?.filter((f) => f.kind === "image") ?? [];
      if (from.some((f) => !f.dataUrl)) setNotice("TAIZU doesn't keep your pictures. Attach it again to make a new version.");
      else paint(lastUser.text, true, from, !lastUser.files?.length);
    }
    else if (lastUser) ask(lastUser.text, true, lastUser.files ?? []);
  };

  const copyAnswer = (m: Msg) => {
    navigator.clipboard?.writeText(m.text).then(() => {
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    }).catch(() => setNotice("Couldn't copy. Select the text and copy it."));
  };

  const toggleSpeak = (m: Msg) => {
    if (speaking === m.id) { stopSpeak.current?.(); return; }
    stopSpeak.current?.();
    setSpeaking(m.id);
    setFetching(true);
    stopSpeak.current = speak(m.text, {
      safe: safe || !!m.safe, language,
      onStart: () => setFetching(false),
      onEnd: () => setSpeaking((s) => (s === m.id ? null : s)),
      onNotice: setNotice,
    });
  };
  // Another chat is open or the answer was replaced: nobody could stop the voice there any more.
  const gone = speaking !== null && !messages.some((m) => m.id === speaking);
  useEffect(() => { if (gone) stopSpeak.current?.(); }, [gone]);

  const toggleListen = () => {
    if (listening) { closeVoice(); return; }
    if (!API_URL || !canRecord()) { setNotice("Voice notes don't work in this browser. Try Chrome or Safari."); return; }
    if (guest && (guestUsed() || messages.length > 0)) { needAccount(); return; }
    stopSpeak.current?.();
    setListening(true);
    setRole("listener");
    setMood("idle");
    requestAnimationFrame(() => { moveZu("seat", true); placePaws(); });
  };
  const closeVoice = (problem?: string) => {
    setListening(false);
    setRole(homeRole);
    if (problem) setNotice(problem);
    requestAnimationFrame(() => { moveZu(spot.current, true); placePaws(); bar.current?.querySelector<HTMLElement>(".mic")?.focus({ preventScroll: true }); });
  };
  const voiceDone = (heard: string, now: boolean, tongue?: string) => {
    closeVoice();
    spoken.current = tongue ? { text: heard, language: tongue } : null;
    onType(`${input.trim()} ${heard}`.trim());
    goesOut.current = now && !busy;
    if (!goesOut.current) requestAnimationFrame(() => document.getElementById("msg")?.focus());
  };
  // Send reads the text from the bar, so a voice note goes out once its words are there, however slow the phone is.
  useEffect(() => {
    if (!goesOut.current || !input) return;
    goesOut.current = false;
    bar.current?.requestSubmit();
  }, [input]);

  const chooseLanguage = (name: string) => {
    setLangOpen(false);
    chooseAnswerLanguage(name).catch(() => setNotice("Your language is saved in this browser, but not in your account."));
  };

  const chooseTone = async (t: Tone) => {
    setTone(t);
    if (user) saveTone(user.id, t).catch(() => setNotice("Couldn't save your tone. It still applies here."));
  };

  const downloadData = async () => {
    try {
      const data = await exportMyData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `taizu-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { setNotice("Couldn't prepare your data. Please try again."); }
  };

  const startTemp = () => {
    if (busy) return;
    setMenuOpen(false);
    setActiveChat(null);
    setMessages([]);
    setTemp((t) => !t);
  };

  const openChat = async (id: string) => {
    setMenuOpen(false);
    setTemp(false);
    if (busy || id === activeChat) return;
    setActiveChat(id);
    try {
      const rows = await loadMessages(id);
      const loaded = rows.map((r) => fromStored(r.id, r.role, r.content, r.model));
      for (const m of loaded) savedAs.current.set(m.id, { chat: id, row: m.id, sources: m.sources });
      setOpening(true);
      setTimeout(() => setOpening(false), 900);
      setMessages(loaded);
      // The chat bar follows the chat that was opened: a text chat shouldn't start painting.
      const last = [...loaded].reverse().find((m) => m.from === "taizu");
      const next = last?.prompt !== undefined ? "image" : section === "image" ? "chat" : section;
      setSection(next);
      setRole(next === "code" ? "developer" : next === "image" ? "artist" : "host");
    } catch {
      setNotice("Couldn't open this chat.");
    }
  };

  const removeChat = async (id: string) => {
    if (!confirmDelete(id)) return;
    try {
      await saveNext(() => deleteConversation(id));
      setChats((list) => list.filter((c) => c.id !== id));
      if (id === activeChat) { setActiveChat(null); setMessages([]); }
    } catch {
      setNotice("Couldn't delete this chat.");
    }
  };

  // Two taps to delete: first tap arms the button, second deletes.
  const [armed, setArmed] = useState<string | null>(null);
  const confirmDelete = (id: string) => {
    if (armed === id) { setArmed(null); return true; }
    setArmed(id);
    setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000);
    return false;
  };

  const addFolder = async (e: FormEvent) => {
    e.preventDefault();
    const n = folderName.trim();
    if (!n) return;
    try {
      const f = await createFolder(n, folders.length);
      setFolders((list) => [...list, f]);
      setFolderName("");
      setAddingFolder(false);
    } catch { setNotice("Couldn't create the folder."); }
  };

  const removeFolder = async (id: string) => {
    if (!confirmDelete(id)) return;
    try {
      await deleteFolder(id);
      setFolders((list) => list.filter((f) => f.id !== id));
      setChats((list) => list.map((c) => (c.folder_id === id ? { ...c, folder_id: null } : c)));
      if (folderView === id) setFolderView(null);
    } catch { setNotice("Couldn't delete the folder."); }
  };

  const moveChat = async (chatId: string, folderId: string | null) => {
    setMoveFor(null);
    try {
      await saveNext(() => moveConversation(chatId, folderId));
      setChats((list) => list.map((c) => (c.id === chatId ? { ...c, folder_id: folderId } : c)));
    } catch { setNotice("Couldn't move this chat."); }
  };

  const current = chats.find((c) => c.id === activeChat) ?? null;
  // The link carries this chat's key after #, so it is shown only once the key is ready.
  const [linkKey, setLinkKey] = useState<{ id: string; key: string | null } | null>(null);
  const shareId = shareOpen ? current?.id : undefined;
  useEffect(() => {
    if (!shareId) return;
    let live = true;
    shareLinkKey(shareId)
      .then((key) => { if (live) setLinkKey({ id: shareId, key }); })
      .catch(() => { if (live) { setShareOpen(false); setNotice("Couldn't prepare the share link. Please try again."); } });
    return () => { live = false; };
  }, [shareId]);
  const shareUrl = current?.share_token && linkKey?.id === current.id
    ? `${window.location.origin}/share/${current.share_token}${linkKey.key ? `#${linkKey.key}` : ""}` : "";

  const toggleShare = async (on: boolean) => {
    if (!current) return;
    setShareBusy(true);
    try {
      await savesDone(); // a chat started a moment ago may still be on its way to the account
      const token = await setSharing(current.id, on);
      setChats((list) => list.map((c) => (c.id === current.id ? { ...c, share_token: token } : c)));
      setCopied(false);
    } catch { setNotice("Couldn't change sharing for this chat."); }
    setShareBusy(false);
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setNotice("Couldn't copy. Select the link and copy it."); }
  };

  const dropTarget = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]");
    return el ? el.dataset.drop ?? null : null;
  };

  const startDrag = (e: React.PointerEvent, c: Conversation) => {
    if (e.button !== 0 || !user) return;
    const touch = e.pointerType !== "mouse";
    const d = { id: c.id, title: c.title, sx: e.clientX, sy: e.clientY, touch, live: false, timer: 0 };
    dragRef.current = d;
    if (touch) {
      d.timer = window.setTimeout(() => {
        d.live = true;
        navigator.vibrate?.(12);
        setDrag({ id: d.id, title: d.title, x: d.sx, y: d.sy });
      }, 380);
    }
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const far = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8;
      if (!d.live) {
        if (!far) return;
        if (d.touch) { clearTimeout(d.timer); dragRef.current = null; return; } // finger moved first: it's a scroll
        d.live = true;
      }
      setDrag({ id: d.id, title: d.title, x: e.clientX, y: e.clientY });
      setDropOn(dropTarget(e.clientX, e.clientY));
    };
    const end = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      clearTimeout(d.timer);
      dragRef.current = null;
      if (d.live) {
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 50);
        const t = e.type === "pointerup" ? dropTarget(e.clientX, e.clientY) : null;
        if (t) moveChat(d.id, t === "none" ? null : t);
      }
      setDrag(null);
      setDropOn(null);
    };
    // While dragging by touch, stop the page from scrolling under the finger
    const noScroll = (e: TouchEvent) => { if (dragRef.current?.live) e.preventDefault(); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("touchmove", noScroll, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("touchmove", noScroll);
    };
  });

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    resizing.current = true;
    const x0 = e.clientX, w0 = sideW;
    const move = (ev: PointerEvent) => {
      const w = Math.max(SIDE_MIN, Math.min(SIDE_MAX, w0 + ev.clientX - x0));
      setSideW(w);
      window.dispatchEvent(new Event("resize"));
    };
    const up = () => {
      resizing.current = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setSideW((w) => { try { localStorage.setItem(SIDE_KEY, String(w)); } catch {} return w; });
      document.body.classList.remove("resizing");
    };
    document.body.classList.add("resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const resizeByKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const w = Math.max(SIDE_MIN, Math.min(SIDE_MAX, sideW + (e.key === "ArrowRight" ? 16 : -16)));
    setSideW(w);
    try { localStorage.setItem(SIDE_KEY, String(w)); } catch {}
    window.dispatchEvent(new Event("resize"));
  };

  const toggleSide = (hide: boolean) => {
    setSideHidden(hide);
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  };

  const newChat = () => {
    if (busy) stopRef.current?.();
    setTemp(false);
    setMenuOpen(false);
    setActiveChat(null);
    setMessages([]);
    setMood("hello");
    setTimeout(() => setMood("idle"), 1600);
  };

  // Chat, Code and Image: the new section opens inside a drop of glass.
  const goSection = (next: "chat" | "code" | "image", from: Element) => {
    if (next === section && !messages.length && !temp) { setMenuOpen(false); return; }
    const change = () => { setSection(next); setRole(next === "code" ? "developer" : next === "image" ? "artist" : "host"); newChat(); };
    if (next === section) change();
    else lensState(() => { change(); setLight({ section: next, calm: 0 }, true); }, from);
  };

  const [modelName, host] = model.split(" on "); // Safe mode also says who runs the model
  const mode3: Mode = safe ? "safe" : fast ? "fast" : "best";
  const chooseMode = (m: Mode) => {
    navigator.vibrate?.(8);
    setTimeout(() => setModeOpen(false), still() ? 0 : 260); // long enough to see the choice land
    if ((m === "safe") !== safe) toggleSafe();
    if (m !== "safe") setMode(m === "fast");
  };

  const setMode = (isFast: boolean) => {
    setFast(isFast);
    showModel("chat", isFast);
  };

  const shownChats = chats.filter(
    (c) => (!folderView || c.folder_id === folderView) && c.title.toLowerCase().includes(find.trim().toLowerCase()),
  );
  const viewName = folders.find((f) => f.id === folderView)?.name;
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  const avatar = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <>
      <div className="bg" data-section={started ? section : "chat"} aria-hidden="true" />

      <section className={`landing ${started ? "gone" : ""}`} aria-hidden={started}>
        <div className="hero">
          <div ref={bigLogo} className="big-logo" role="img" aria-label="TAIZU"><Logo aria-hidden="true" /></div>
          <h1 className="sr-only">TAIZU AI, the assistant by AIVIZOR</h1>
          <p className="headline"><Words text="One assistant." wait={250} /> <span className="rest"><Words text="The right AI model for every question." wait={420} /></span></p>
          <button
            ref={tryBtn}
            className="btn try-btn"
            onClick={onTry}
            disabled={!authReady}
          >
            Try TAIZU AI
          </button>
        </div>
        <ThemeSwitch className="land-theme" />
        <nav className="land-nav" aria-label="About TAIZU">
          <Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/aivizor">AIVIZOR</Link>
        </nav>
      </section>

      {askSignIn && (
        <div className="signin-wrap" onClick={() => setAskSignIn(false)}>
          <div className="signin glass" role="dialog" aria-labelledby="signin-title" onClick={(e) => e.stopPropagation()}>
            <Logo className="signin-logo" weight={8} aria-hidden="true" />
            <h2 id="signin-title">{continuing ? "Sign in to continue this chat" : guestDone ? "Sign in to keep going" : "Sign in to TAIZU"}</h2>
            <p>{continuing ? "The shared chat is copied into your account, so you can keep talking. The original stays as it is." : guestDone ? "It's free. Your chat comes with you and is saved, and you also get images, files, web search and memory." : "Your chats are saved to your account, on every device."}</p>
            <button className="google-btn" onClick={signInWithGoogle}>
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              Continue with Google
            </button>
            <p className="age-note">By continuing, you confirm you are 18 or older and agree to the <Link href="/terms" target="_blank">Terms</Link> and <Link href="/privacy" target="_blank">Privacy Policy</Link>.</p>
            <button className="text-btn" onClick={() => setAskSignIn(false)}>Not now</button>
          </div>
        </div>
      )}

      {shareOpen && current && (
        <div className="signin-wrap" onClick={() => setShareOpen(false)}>
          <div className="signin share glass" role="dialog" aria-labelledby="share-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="share-title">Share this chat</h2>
            {current.share_token ? (
              <>
                <p>Anyone with this link can read this chat. They can&apos;t reply or see your other chats.</p>
                <div className="link-row">
                  <input readOnly value={shareUrl || "Preparing link…"} aria-label="Share link" onFocus={(e) => e.target.select()} />
                  <button className="btn" onClick={copyLink} disabled={!shareUrl}>{copied ? "Copied" : "Copy"}</button>
                </div>
                <button className="text-btn danger" disabled={shareBusy} onClick={() => toggleShare(false)}>Stop sharing</button>
              </>
            ) : (
              <>
                <p>Create a link so anyone can read this chat, including messages you add later. They can&apos;t reply or see your other chats.</p>
                <button className="google-btn" disabled={shareBusy} onClick={() => toggleShare(true)}>Create link</button>
              </>
            )}
            <button className="text-btn" onClick={() => setShareOpen(false)}>Close</button>
          </div>
        </div>
      )}

      <Preview />
      <Canvas />

      {settingsOpen && (
        <div className="signin-wrap" onClick={() => setSettingsOpen(false)}>
          <div className="signin settings" role="dialog" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="settings-title">Settings</h2>
            <section>
              <h3>Appearance</h3>
              <p>System follows your device. Your choice is remembered in this browser.</p>
              <ThemeSwitch labels />
            </section>
            <section>
              <h3>Answer language</h3>
              <p>TAIZU answers in the language you write in. Choose one here to always get that one.</p>
              <button className="sheet-row" aria-expanded={langOpen} onClick={() => setLangOpen((o) => !o)}>
                <IconLanguage /><span><b>{language || "Automatic"}</b></span><IconNext />
              </button>
              {langOpen && <LanguagePicker value={language} onPick={chooseLanguage} />}
            </section>
            <section>
              <h3>Tone</h3>
              <p>How TAIZU talks to you.</p>
              <div className="tone-grid" role="radiogroup" aria-label="Tone">
                {TONES.map((t) => (
                  <button key={t} role="radio" aria-checked={tone === t} className={tone === t ? "on" : ""} onClick={() => chooseTone(t)}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <div className="set-row">
                <h3>Memory</h3>
                <button
                  role="switch"
                  aria-label="Memory"
                  aria-checked={memoryOn}
                  className={`switch ${memoryOn ? "on" : ""}`}
                  onClick={() => {
                    const on = !memoryOn;
                    setMemoryOn(on);
                    if (user) saveMemoryEnabled(user.id, on).catch(() => setNotice("Couldn't save the memory setting."));
                  }}
                ><span /></button>
              </div>
              <p>{memoryOn ? "TAIZU remembers useful things you share, like your name or how you like answers, to help you better in every chat. Temporary chats are never remembered." : "Memory is off. TAIZU won't use or save anything about you."}</p>
              {memories.length > 0 ? (
                <ul className="mem-list">
                  {memories.map((m) => (
                    <li key={m.id}>
                      <span>{m.content}</span>
                      <button onClick={() => deleteMemory(m.id).then(() => setMemories((l) => l.filter((x) => x.id !== m.id))).catch(() => setNotice("Couldn't delete that memory."))} aria-label={`Forget: ${m.content}`} title="Forget">×</button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty">Nothing remembered yet.</p>
              )}
              {memories.length > 0 && (
                <button className="text-btn danger" onClick={() => clearMemories().then(() => setMemories([])).catch(() => setNotice("Couldn't delete your memories."))}>Forget everything</button>
              )}
            </section>
            {user && API_URL && <Today />}
            <section>
              <h3>Privacy</h3>
              <p>Your chats are never sold. In normal mode, some AI providers may use messages to improve their products. Safe mode (the shield in the chat bar) uses only providers whose terms say they don&apos;t train on them. Temporary chats are not saved. <Link href="/privacy" target="_blank">Privacy Policy</Link></p>
              <button className="btn" onClick={downloadData}>Download my data</button>
            </section>
            {user && (
              <section>
                <h3>Delete account</h3>
                {deleteText === null ? (
                  <>
                    <p>Removes your account and everything in it.</p>
                    <button className="text-btn danger" onClick={() => setDeleteText("")}>Delete my account</button>
                  </>
                ) : (
                  <form className="delete-box" onSubmit={(e) => { e.preventDefault(); if (deleteText.trim().toUpperCase() === "DELETE" && !deleting) removeAccount(); }}>
                    <p>This deletes your chats, folders, memories and share links for good. It can&apos;t be undone, so download your data first if you want to keep it.</p>
                    <label>Type DELETE to confirm
                      <input autoFocus value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoComplete="off" />
                    </label>
                    <div>
                      <button type="button" className="btn" disabled={deleting} onClick={() => setDeleteText(null)}>Keep my account</button>
                      <button type="submit" className="btn del" disabled={deleting || deleteText.trim().toUpperCase() !== "DELETE"}>{deleting ? "Deleting…" : "Delete for good"}</button>
                    </div>
                  </form>
                )}
              </section>
            )}
            <button className="text-btn" onClick={() => { setSettingsOpen(false); setDeleteText(null); }}>Done</button>
          </div>
        </div>
      )}

      {drag && (
        <div className="drag-ghost glass" style={{ transform: `translate(${drag.x + 18}px, ${drag.y + 16}px)` }} aria-hidden="true">
          <IconChat /><span>{drag.title}</span>
        </div>
      )}

      <div className={`app ${started ? "show" : ""} ${sideHidden ? "side-hidden" : ""}`} style={{ "--side-w": `${sideW}px` } as React.CSSProperties}>
        <aside className={`sidebar glass ${menuOpen ? "open" : ""}`} aria-label="Sidebar">
          <div className="top">
            <Logo weight={9} className={`logo-slot ${logoDocked ? "on" : ""}`} aria-hidden="true" />
            <b>TAIZU</b>
            <button className="mini side-close" onClick={() => toggleSide(true)} aria-label="Hide sidebar" title="Hide sidebar"><IconSidebar /></button>
          </div>
          <div
            className="side-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            aria-valuemin={SIDE_MIN}
            aria-valuemax={SIDE_MAX}
            aria-valuenow={sideW}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={resizeByKey}
            onDoubleClick={() => { setSideW(SIDE_DEFAULT); try { localStorage.setItem(SIDE_KEY, String(SIDE_DEFAULT)); } catch {} window.dispatchEvent(new Event("resize")); }}
            title="Drag to resize · double-click to reset"
          />
          <button className="btn" onClick={newChat}><IconPlus />New chat</button>
          <button className={`item temp-btn ${temp ? "on" : ""}`} onClick={startTemp} aria-pressed={temp}>
            <IconGhost /><span>Temporary chat</span>
          </button>
          <label className="search">
            <IconSearch />
            <input placeholder="Search chats" aria-label="Search chats" value={find} onChange={(e) => setFind(e.target.value)} />
          </label>
          <div className="grow">
            <Glide on={section} className="list">
              {([["chat", "Chat", IconChat], ["code", "Code", IconCode], ["image", "Image", IconImage]] as const).map(([v, label, Icon]) => (
                <button key={v} className="item" aria-pressed={section === v} onClick={(e) => goSection(v, e.currentTarget)}><Icon /><span>{label}</span></button>
              ))}
            </Glide>
            {user && (
              <>
                <div className="lbl row">
                  <span>Folders</span>
                  <button className="mini" onClick={() => setAddingFolder((a) => !a)} aria-label="New folder" title="New folder"><IconPlus /></button>
                </div>
                {addingFolder && (
                  <form className="folder-new" onSubmit={addFolder}>
                    <input autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="Folder name" aria-label="Folder name" maxLength={60} />
                    <button className="btn" type="submit">Add</button>
                  </form>
                )}
                <div className="list">
                  {folders.map((f) => (
                    <div key={f.id} data-drop={f.id} className={`item chat ${folderView === f.id ? "on" : ""} ${dropOn === f.id ? "drop" : ""}`}>
                      <button className="chat-open" onClick={() => setFolderView((v) => (v === f.id ? null : f.id))} aria-pressed={folderView === f.id}>
                        <IconFolder /><span>{f.name}</span><em>{chats.filter((c) => c.folder_id === f.id).length}</em>
                      </button>
                      <button
                        className={`chat-del ${armed === f.id ? "armed" : ""}`}
                        onClick={() => removeFolder(f.id)}
                        aria-label={armed === f.id ? `Tap again to delete folder ${f.name}` : `Delete folder ${f.name}`}
                        title={armed === f.id ? "Tap again to delete (chats are kept)" : "Delete folder"}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  ))}
                  {folders.length === 0 && !addingFolder && <div className="empty">Group chats into folders with +</div>}
                </div>
              </>
            )}
            <div className={`lbl row ${drag ? "drop-zone" : ""} ${dropOn === "none" ? "drop" : ""}`} data-drop={drag ? "none" : undefined}>
              <span>{drag ? "Drop here to remove from folder" : !user ? "Sign in to save chats" : viewName ?? "Your chats"}</span>
              {viewName && <button className="text-btn small" onClick={() => setFolderView(null)}>All chats</button>}
            </div>
            <div className="list">
              {shownChats.map((c) => (
                <div key={c.id} className="chat-wrap">
                  <div className={`item chat ${c.id === activeChat ? "on" : ""} ${drag?.id === c.id ? "lifted" : ""}`}>
                    <button
                      className="chat-open"
                      onPointerDown={(e) => startDrag(e, c)}
                      onClick={() => { if (!justDragged.current) openChat(c.id); }}
                      onContextMenu={(e) => { if (dragRef.current?.touch) e.preventDefault(); }}
                      draggable={false}
                    ><IconChat /><span>{c.title}</span></button>
                    <button className="chat-del" onClick={() => setMoveFor((m) => (m === c.id ? null : c.id))} aria-label={`Move ${c.title} to a folder`} aria-expanded={moveFor === c.id} title="Move to folder">
                      <IconFolder />
                    </button>
                    <button
                      className={`chat-del ${armed === c.id ? "armed" : ""}`}
                      onClick={() => removeChat(c.id)}
                      aria-label={armed === c.id ? `Tap again to delete ${c.title}` : `Delete ${c.title}`}
                      title={armed === c.id ? "Tap again to delete" : "Delete"}
                    >
                      <IconTrash />
                    </button>
                  </div>
                  {moveFor === c.id && (
                    <div className="move-menu" role="menu">
                      <button role="menuitem" className={c.folder_id === null ? "on" : ""} onClick={() => moveChat(c.id, null)}>No folder</button>
                      {folders.map((f) => (
                        <button key={f.id} role="menuitem" className={c.folder_id === f.id ? "on" : ""} onClick={() => moveChat(c.id, f.id)}>{f.name}</button>
                      ))}
                      {folders.length === 0 && <span className="empty">Create a folder first</span>}
                    </div>
                  )}
                </div>
              ))}
              {user && chats.length > 0 && shownChats.length === 0 && <div className="empty">No chats match.</div>}
            </div>
          </div>

          {user ? (
            <div className="account">
              <div className="account-row">
              <button className="item account-btn" onClick={() => { setAccountOpen((o) => !o); setModeOpen(false); }} aria-expanded={accountOpen}>
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element -- small Google profile photo
                  <img src={avatar} alt="" className="avatar" referrerPolicy="no-referrer" />
                ) : <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>}
                <span>{name}</span>
              </button>
              <ThemeSwitch />
              </div>
              {accountOpen && (
                <div className="account-menu">
                  <button className="btn" onClick={() => { setSettingsOpen(true); setAccountOpen(false); setMenuOpen(false); }}><IconSettings />Settings</button>
                  <button className="btn signout" onClick={signOut}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <div className="guest-row">
              {hasBackend && <button className="btn" onClick={() => { setGuestDone(false); setAskSignIn(true); }}>Sign in</button>}
              <ThemeSwitch />
            </div>
          )}

          {sheetUp && (
            <>
              <button className={`sheet-away ${modeOpen ? "on" : ""}`} aria-label="Close" tabIndex={-1} onClick={() => setModeOpen(false)} />
              <ModeSheet open={modeOpen} mode={mode3} language={language} onMode={chooseMode} onLanguage={chooseLanguage} onClose={() => setModeOpen(false)} onGone={() => setSheetUp(false)} />
            </>
          )}
          <button className={`btn model-btn ${safe ? "safe" : ""} ${sheetUp ? "up" : ""}`} aria-expanded={modeOpen} aria-haspopup="dialog" title="Choose a mode" onClick={() => { setModeOpen(!modeOpen); if (!modeOpen) setSheetUp(true); setAccountOpen(false); }}>
            {safe ? <IconShield /> : <span className="dot" />}
            <span>
              <small>{safe ? `Safe mode${host ? `, on ${host}` : ""}` : fast ? "Fast" : "Best"}{language && `, in ${language}`}</small>
              <strong className={modelFade ? "swap" : ""}>{modelName}</strong>
            </span>
          </button>
        </aside>

        <div className={`scrim ${menuOpen ? "on" : ""}`} onClick={() => setMenuOpen(false)} aria-hidden="true" />

        <section
          className={`main ${dropping ? "dropping" : ""}`}
          aria-label="Chat"
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
          onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }}
          onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDropping(false); addFiles(e.dataTransfer.files); } }}
        >
          {dropping && <div className="drop-hint" aria-hidden="true">Drop files to attach</div>}
          <button className="ic glass menu" aria-label="Open sidebar" onClick={() => setMenuOpen((o) => !o)}><IconMenu /></button>
          {sideHidden && <button className="ic glass side-open" aria-label="Show sidebar" title="Show sidebar" onClick={() => toggleSide(false)}><IconSidebar /></button>}
          {user && current && !temp && (
            <button className="btn share-btn" onClick={() => setShareOpen(true)} aria-label="Share this chat">
              <IconShare /><span>{current.share_token ? "Shared" : "Share"}</span>
            </button>
          )}
          <Ghosts on={temp} chatting={messages.length > 0} hush={readingUp} />
          {temp && messages.length > 0 && <div className="temp-pill glass" role="status"><IconGhost />Temporary chat · not saved</div>}
          <div className={`thread ${opening ? "opening" : ""}`} ref={thread}>
            {messages.length === 0 ? (
              <Hello
                key={`${started}-${temp}-${section}`}
                section={section}
                name={user ? name.split(" ")[0] : undefined}
                temp={temp}
                wait={logoDocked ? 40 : 620}
                onPick={(text) => { onType(text); document.getElementById("msg")?.focus(); }}
              />
            ) : (
              messages.map((m) =>
                m.from === "user" ? (
                  <div key={m.id} className="msg u glass" dir="auto" lang={scriptOf(m.text).lang}>
                    {m.files?.length ? <FileChips files={m.files} /> : null}
                    {m.text}
                  </div>
                ) : (
                  <div key={m.id} className="msg a">
                    {(m.model || m.streaming) && (
                      <div className={`badge ${m.model ? "" : "choosing"}`} key={m.model ?? "choosing"}>
                        {m.safe ? <IconShield /> : <span className="dot" />}
                        {m.model ?? (m.safe ? "Choosing a safe model" : fast ? "Choosing a fast model" : "Choosing the best model")}
                        {m.safe && m.model && <em>Safe</em>}
                      </div>
                    )}
                    {m.prompt !== undefined && m.streaming && (
                      <div className={`painting ${m.shape ?? "square"}`} role="status" aria-label="Making your image">
                        <i /><i /><i />
                        <LivingLine className="painting-line" mood="paint" tone="image" mark={132} />
                        <span className="shimmer">Painting</span>
                      </div>
                    )}
                    {m.image && (
                      <figure className={`gen ${m.shape ?? "square"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- generated picture shown from memory */}
                        <img src={m.image} alt={m.prompt ?? "Generated image"} />
                      </figure>
                    )}
                    {m.imageGone && <div className="gen-gone">This picture isn&apos;t kept on TAIZU&apos;s servers, for your privacy. Use ↻ to make it again.</div>}
                    {m.streaming && !m.text && m.prompt === undefined && (
                      <div className="working" role="status">
                        <LivingLine className="working-line" mood="think" tone={section} mark={46} weight={9} />
                        <span className="shimmer" key={String(m.searching)}>{m.searching ? "Searching the web" : "Thinking"}</span>
                      </div>
                    )}
                    {m.failed ? (
                      <div className="failed">
                        {m.text}
                        {!m.final && !busy && m.id === messages[messages.length - 1]?.id && <button className="btn" onClick={regenerate}><IconRedo />Try again</button>}
                      </div>
                    ) : m.text ? <SmoothAnswer text={linkCitations(m.text, m.sources)} live={!!m.streaming} onGrow={keepEnd} /> : null}
                    {m.memoryNote && !m.streaming && (
                      <button className="mem-note" onClick={() => setSettingsOpen(true)} title="See or delete in Settings">
                        <span aria-hidden="true">✓</span> Memory updated · {m.memoryNote}
                      </button>
                    )}
                    {m.noResults && !m.streaming && <div className="no-results"><IconGlobe />Web search found no results this time.</div>}
                    {!!m.sources?.length && !m.streaming && (
                      <Sources text={m.text} sources={m.sources} />
                    )}
                    {!m.streaming && !m.failed && (m.image || m.imageGone) && (
                      <div className="actions">
                        {m.image && <button onClick={() => downloadImage(m)} aria-label="Download image" title="Download"><IconDownload /></button>}
                        {m.id === messages[messages.length - 1]?.id && (
                          <button onClick={regenerate} disabled={busy} aria-label="Make it again" title="Make it again"><IconRedo /></button>
                        )}
                      </div>
                    )}
                    {!m.streaming && !m.failed && m.text && (
                      <div className="actions">
                        {m.text.length > 280 && <button onClick={() => openCanvas(m)} aria-label="Open in Canvas" title="Open in Canvas (edit, Word, PDF)"><IconDoc /></button>}
                        <button onClick={() => copyAnswer(m)} aria-label="Copy answer" title="Copy">{copiedId === m.id ? <span className="ok">Copied</span> : <IconCopy />}</button>
                        {(API_URL || canSpeak()) && (
                          <button onClick={() => toggleSpeak(m)} aria-label={speaking === m.id ? "Stop reading" : "Read aloud"} aria-pressed={speaking === m.id} aria-busy={speaking === m.id && fetching} title={speaking === m.id ? "Stop" : "Read aloud"} className={speaking === m.id ? "on" : ""}>
                            {speaking === m.id ? <IconStop /> : <IconSpeaker />}
                          </button>
                        )}
                        {m.id === messages[messages.length - 1]?.id && (
                          <button onClick={regenerate} disabled={busy} aria-label="Regenerate answer" title="Regenerate"><IconRedo /></button>
                        )}
                      </div>
                    )}
                  </div>
                ),
              )
            )}
            {!busy && !guest && messages[messages.length - 1]?.from === "user" && (
              <div className="msg a"><div className="failed">This message has no answer yet.<button className="btn" onClick={regenerate}><IconRedo />Answer it</button></div></div>
            )}
          </div>
          {notice && (
            <div className={`notice glass ${leaving ? "leaving" : ""}`} role="status" key={notice}>
              {notice}
              <button className="text-btn" onClick={() => setLeaving(true)}>OK</button>
            </div>
          )}
          {awayFromEnd && (
            <button className="to-end glass" onClick={() => { stick.current = true; toEnd(true); }} aria-label="Go to the latest message">
              <svg viewBox="0 0 24 24" className="i" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          )}
          {listening && <Voice ref={voiceCard} tone={section} safe={safe} before={input.trim() || (messages.filter((m) => m.from === "user").pop()?.text ?? "")} onDone={voiceDone} onCancel={closeVoice} />}
          <form inert={listening} className={`bar glass ${tall ? "tall" : ""} ${listening ? "resting" : ""} ${files.length || reading ? "has-files" : ""} ${section === "image" ? "image-mode" : ""}`} ref={bar} onSubmit={send}>
            {(files.length > 0 || reading) && (
              <div className="tray">
                <FileChips files={files} onRemove={removeFile} />
                {reading && <span className="chip reading">Reading file…</span>}
              </div>
            )}
            <input ref={fileInput} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
            <button type="button" className="ic" aria-label="Attach files" title="Attach images, PDFs or text files" onClick={() => (guest ? needAccount() : fileInput.current?.click())}><IconAttach /></button>
            <div className="ask" data-text={input}>
            <textarea
              id="msg"
              dir="auto"
              rows={1}
              value={input}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={onKey}
              onPaste={(e) => {
                const pics = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
                if (pics.length) { e.preventDefault(); addFiles(pics); }
              }}
              placeholder={section === "image" ? "Describe it" : temp ? "Not saved…" : "Ask TAIZU"}
              aria-label="Message TAIZU"
              autoComplete="off"
            />
            </div>
            <button
              type="button"
              className={`ic safe-toggle ${safe ? "on" : ""}`}
              aria-label={safe ? "Safe mode is on. Turn it off" : "Turn on Safe mode"}
              aria-pressed={safe}
              title={safe ? "Safe mode on" : "Safe mode"}
              onClick={toggleSafe}
            >
              <IconShield />{safe && <span>Safe mode</span>}
            </button>
            <button
              type="button"
              className={`ic web-toggle ${web ? "on" : ""}`}
              aria-label={web ? "Web search is on. Turn it off" : "Search the web"}
              aria-pressed={web}
              title={web ? "Web search on" : "Search the web"}
              onClick={() => {
                if (safe) { setNotice("Web search is off in Safe mode, because the search service receives your search words."); return; }
                if (!user || !API_URL) { needAccount(); return; }
                setWeb((w) => !w);
              }}
            >
              <IconGlobe />
            </button>
            <button type="button" className="ic mic" aria-label="Voice note" title="Speak in any language" onClick={toggleListen}><IconMic /></button>
            {section === "image" ? (
              <Glide on={imgSize} className="seg size-seg" role="group" aria-label="Picture shape">
                {([["square", "1:1", "Square"], ["portrait", "3:4", "Portrait"], ["landscape", "4:3", "Landscape"]] as const).map(([v, l, t]) => (
                  <button key={v} type="button" aria-pressed={imgSize === v} aria-label={t} title={t} onClick={() => setImgSize(v)}>{l}</button>
                ))}
              </Glide>
            ) : safe ? null : (
              <Glide on={fast} className="seg" role="group" aria-label="Mode">
                <button type="button" aria-pressed={!fast} onClick={() => setMode(false)}>Best</button>
                <button type="button" aria-pressed={fast} onClick={() => setMode(true)}>Fast</button>
              </Glide>
            )}
            <button type="submit" className={`ic send ${busy ? "stop" : ""}`} aria-label={busy ? "Stop" : "Send"}>{busy ? <IconStop key="stop" /> : <IconSend key="send" />}</button>
          </form>
        </section>
      </div>

      <div className={`zu-window ${readingUp && started ? "reading" : ""}`} style={clipH !== null ? { height: clipH } : undefined}>
        <Zu
          ref={zuWrap}
          mood={mood}
          role={role}
          sheet={started && temp}
          blind={started && safe}
          className={`zu-wrap ${menuOpen ? "away" : ""}`}
          onActivate={started && !pawsOn ? hideZu : undefined}
          label="Hide Zu behind the chat bar"
        />
      </div>
      <button
        className={`zu-paws ${pawsOn ? "on" : ""} ${pawsOn && mood === "thinking" ? "drum" : ""} ${pawsOn && mood === "done" ? "hop" : ""} ${menuOpen ? "away" : ""}`}
        style={{ left: pawPos.x, top: pawPos.y }}
        onClick={showZu}
        aria-label="Bring Zu back"
        tabIndex={pawsOn ? 0 : -1}
        aria-hidden={!pawsOn}
      >
        <svg viewBox="0 0 84 30" aria-hidden="true">
          <g className="paw l">
            <path d="M10 4 h22 v12 h-22 z" fill="#f6c344" />
            <ellipse cx="21" cy="15" rx="14" ry="9" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="12.5" cy="23" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="21" cy="25" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="29.5" cy="23" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <ellipse cx="21" cy="16" rx="11" ry="6" fill="#fff" />
          </g>
          <g className="paw r">
            <path d="M52 4 h22 v12 h-22 z" fill="#f6c344" />
            <ellipse cx="63" cy="15" rx="14" ry="9" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="54.5" cy="23" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="63" cy="25" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <circle cx="71.5" cy="23" r="5" fill="#fff" stroke="#e0a22c" strokeWidth="2.5" />
            <ellipse cx="63" cy="16" rx="11" ry="6" fill="#fff" />
          </g>
        </svg>
      </button>
      <div className="tag" hidden={!started || menuOpen}>{!API_URL ? "Preview · replies are samples" : guest ? <>18+ only. By chatting you accept our <Link href="/terms" target="_blank">Terms</Link> and <Link href="/privacy" target="_blank">Privacy</Link>.</> : safe ? "Safe mode · not used for AI training" : "TAIZU can make mistakes. Check important info."}</div>
    </>
  );
}

function FileChips({ files, onRemove }: { files: Attachment[]; onRemove?: (id: string) => void }) {
  return (
    <div className="chips">
      {files.map((f) => (
        <span key={f.id} className={`chip ${f.kind}`} title={f.note ? `${f.name} (${f.note})` : f.name}>
          {f.kind === "image" && f.dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own image
            <img src={f.dataUrl} alt={f.name} />
          ) : (
            <span className="chip-icon" aria-hidden="true">{f.kind === "image" ? "IMG" : (f.name.split(".").pop() ?? "FILE").slice(0, 4).toUpperCase()}</span>
          )}
          <span className="chip-name">{f.name}</span>
          {onRemove && <button type="button" onClick={() => onRemove(f.id)} aria-label={`Remove ${f.name}`}>×</button>}
        </span>
      ))}
    </div>
  );
}

// Shows an answer that is still arriving at an even pace, instead of in uneven bursts.
function SmoothAnswer({ text, live, onGrow }: { text: string; live: boolean; onGrow: () => void }) {
  const [shown, setShown] = useState(() => (live ? 0 : text.length));
  const target = useRef(text.length);
  useEffect(() => { target.current = text.length; }, [text]);
  if (live && shown > text.length) setShown(text.length); // the answer started over
  // Once an answer has been shown to its end, a later change (an edit in the Canvas) appears at once.
  const [whole, setWhole] = useState(!live);
  if (!whole && !live && shown >= text.length) setWhole(true);
  const behind = !whole && shown < text.length;
  useEffect(() => {
    if (!behind) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setShown((n) => {
        const left = target.current - n;
        if (left <= 0) return n;
        // About 90 characters a second, faster when far behind so it never lags much.
        const speed = 0.09 + left / 900;
        return Math.min(target.current, n + Math.max(1, Math.round(speed * dt)));
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [behind]);
  // Before the new words are painted, so the chat never shows them out of view first.
  useLayoutEffect(() => { onGrow(); }, [shown, text, onGrow]);
  const typing = live || behind;
  return (
    <div className={typing ? "typing" : "typed"}>
      <Markdown text={behind ? text.slice(0, shown) : text} />
    </div>
  );
}
