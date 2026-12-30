"use client";

import { useEffect, useRef, useState } from "react";
import { PREVIEW_EVENT } from "./Markdown";

// Locked previews can't use real storage; give them an in-memory one so apps still work.
const SHIM = "<script>(function(){function m(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}" +
  "['localStorage','sessionStorage'].forEach(function(n){try{window[n].length}catch(e){Object.defineProperty(window,n,{value:m(),configurable:true})}})})();</script>";

function withMemoryStorage(html: string): string {
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (h) => h + SHIM);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (h) => h + SHIM);
  if (/^\s*<!doctype[^>]*>/i.test(html)) return html.replace(/^\s*<!doctype[^>]*>/i, (h) => h + SHIM);
  return SHIM + html;
}

const pageOf = (code: string) =>
  withMemoryStorage(/^\s*<svg/i.test(code) ? `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh">${code}</body>` : code);

// Runs code from an answer in a locked box (public/run.html): the page can't reach TAIZU, the user's sign-in or their data.
export default function Preview() {
  const [code, setCode] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLIFrameElement>(null);

  // The box says when it is ready, and then gets the code, once.
  useEffect(() => {
    if (code === null) return;
    const ready = (e: MessageEvent) => {
      if (e.source !== box.current?.contentWindow || e.data !== "taizu-ready") return;
      window.removeEventListener("message", ready);
      box.current?.contentWindow?.postMessage(pageOf(code), "*"); // a locked box has no address to name here
    };
    window.addEventListener("message", ready);
    return () => window.removeEventListener("message", ready);
  }, [code, run]);

  useEffect(() => {
    const open = (e: Event) => { setCode((e as CustomEvent<string>).detail); setRun((n) => n + 1); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setCode(null); };
    const close = () => setCode(null);
    window.addEventListener(PREVIEW_EVENT, open);
    window.addEventListener("taizu-canvas", close);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener(PREVIEW_EVENT, open); window.removeEventListener("taizu-canvas", close); window.removeEventListener("keydown", key); };
  }, []);

  // Desktop: make room for the preview so the chat stays usable beside it.
  useEffect(() => {
    document.body.classList.toggle("previewing", code !== null);
    window.dispatchEvent(new Event("resize"));
    return () => document.body.classList.remove("previewing");
  }, [code]);

  if (code === null) return null;
  const download = () => {
    const url = URL.createObjectURL(new Blob([pageOf(code)], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "taizu-preview.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <aside className="preview glass" aria-label="Live preview">
      <header>
        <b>Live preview</b>
        <div>
          <button onClick={() => setRun((n) => n + 1)}>Reload</button>
          <button onClick={() => navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}>{copied ? "Copied" : "Copy"}</button>
          <button onClick={download}>Download</button>
          <button onClick={() => setCode(null)} aria-label="Close preview">✕</button>
        </div>
      </header>
      <iframe
        key={run}
        ref={box}
        title="Live preview"
        src="/run.html"
        sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock"
        referrerPolicy="no-referrer"
      />
    </aside>
  );
}
