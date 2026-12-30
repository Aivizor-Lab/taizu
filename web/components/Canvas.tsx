"use client";

import { useEffect, useRef, useState } from "react";
import Markdown, { PREVIEW_EVENT } from "./Markdown";
import { fileName, titleOf } from "@/lib/doc-names";

export const CANVAS_EVENT = "taizu-canvas";
export const CANVAS_SAVE_EVENT = "taizu-canvas-save";
export const CANVAS_SAVED_EVENT = "taizu-canvas-saved";

// A document view beside the chat: read it like a page, edit it, download Word or PDF.
export default function Canvas() {
  const [doc, setDoc] = useState<{ id: string; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = (e: Event) => { setDoc((e as CustomEvent<{ id: string; text: string }>).detail); setEditing(false); };
    const close = () => setDoc(null);
    let timer = 0;
    const saved = () => { setNote("Saved"); clearTimeout(timer); timer = window.setTimeout(() => setNote(""), 1600); };
    window.addEventListener(CANVAS_SAVED_EVENT, saved);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setDoc(null); };
    window.addEventListener(CANVAS_EVENT, open);
    window.addEventListener(PREVIEW_EVENT, close);
    window.addEventListener("keydown", key);
    return () => { clearTimeout(timer); window.removeEventListener(CANVAS_SAVED_EVENT, saved); window.removeEventListener(CANVAS_EVENT, open); window.removeEventListener(PREVIEW_EVENT, close); window.removeEventListener("keydown", key); };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("previewing", doc !== null);
    window.dispatchEvent(new Event("resize"));
    return () => document.body.classList.remove("previewing");
  }, [doc]);

  if (!doc) return null;
  const title = titleOf(doc.text);
  const flash = (t: string) => { setNote(t); setTimeout(() => setNote(""), 1600); };

  const change = (text: string) => {
    setDoc({ ...doc, text });
    window.dispatchEvent(new CustomEvent(CANVAS_SAVE_EVENT, { detail: { id: doc.id, text } }));
  };

  const word = async () => {
    try {
      const { markdownToDocx } = await import("@/lib/docx"); // big library: loaded only when needed
      const blob = await markdownToDocx(doc.text);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName(title, "docx");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { flash("Couldn't make the Word file"); }
  };

  // PDF: the browser's own print-to-PDF, with a clean page style.
  const pdf = () => {
    const html = page.current?.innerHTML ?? "";
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    document.body.appendChild(frame);
    const d = frame.contentDocument!;
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, "&lt;")}</title><style>
      @page{margin:18mm 16mm}body{font:11.5pt/1.6 -apple-system,"Segoe UI",Inter,Arial,sans-serif;color:#111;margin:0}
      h1{font-size:22pt;margin:0 0 10pt}h2{font-size:16pt;margin:18pt 0 6pt}h3{font-size:13pt;margin:14pt 0 4pt}
      p{margin:0 0 8pt}ul,ol{margin:0 0 8pt;padding-left:18pt}a{color:#1a4fd6}
      table{border-collapse:collapse;width:100%;margin:0 0 10pt;font-size:10pt}th,td{border:1px solid #ccc;padding:5pt 7pt;text-align:left;vertical-align:top}th{background:#f0f0f0}
      pre{background:#f4f4f5;padding:8pt;border-radius:4pt;white-space:pre-wrap;font:9.5pt/1.45 Consolas,monospace}code{font-family:Consolas,monospace}
      blockquote{margin:0 0 8pt;padding-left:10pt;border-left:2pt solid #ccc;color:#444}.md-code-top{display:none}
    </style></head><body>${html}</body></html>`);
    d.close();
    setTimeout(() => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 1500);
    }, 250);
  };

  return (
    <aside className="preview canvas glass" aria-label="Canvas">
      <header>
        <b title={title}>{title}</b>
        <div>
          {note && <span className="note">{note}</span>}
          <button onClick={() => setEditing((e) => !e)} aria-pressed={editing}>{editing ? "Done" : "Edit"}</button>
          <button onClick={() => navigator.clipboard?.writeText(doc.text).then(() => flash("Copied")).catch(() => {})}>Copy</button>
          <button onClick={word}>Word</button>
          <button onClick={pdf}>PDF</button>
          <button onClick={() => setDoc(null)} aria-label="Close canvas">✕</button>
        </div>
      </header>
      {editing ? (
        <textarea className="canvas-edit" dir="auto" value={doc.text} onChange={(e) => change(e.target.value)} aria-label="Edit document" spellCheck />
      ) : (
        <div className="canvas-scroll" tabIndex={0} role="region" aria-label="Document">
          <div className="paper" ref={page}><Markdown text={doc.text} /></div>
        </div>
      )}
    </aside>
  );
}
