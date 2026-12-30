"use client";

import { memo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { siteName } from "@/lib/sources";
import { scriptOf } from "@/lib/script";

export const PREVIEW_EVENT = "taizu-preview";

// Renders TAIZU's answers. Raw HTML in answers is never rendered (safe by default).
function CodeBlock({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = String((children as { props?: { children?: unknown } })?.props?.children ?? "").replace(/\n$/, "");
  const lang = /language-(\w+)/.exec(String((children as { props?: { className?: string } })?.props?.className ?? ""))?.[1];
  const previewable = lang === "html" || lang === "svg" || /^\s*(<!doctype html|<html|<svg)/i.test(text);
  return (
    <div className="md-code">
      <div className="md-code-top">
        <span>{lang ?? "code"}</span>
        {previewable && (
          <button type="button" className="run" onClick={() => window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: text }))}>
            ▶ Preview
          </button>
        )}
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre tabIndex={0}>{children}</pre>
    </div>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ href, children }) => {
    const label = String(Array.isArray(children) ? children.join("") : children);
    const n = /^\[\d{1,2} (.+)\]$/.exec(label);
    // A bare web address is shown as the site's name; the link still goes to the page.
    const bare = /^(?:https?:\/\/|www\.)\S+$/i.test(label) && href;
    return (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={n ? "cite" : undefined} aria-label={n ? `Source: ${n[1]}` : undefined} title={bare ? href : undefined}>
        {n ? n[1] : bare ? siteName(bare) : children}
      </a>
    );
  },
  // Never load a picture by itself: a page or file with hidden instructions could make an answer send
  // the user's details out in a picture's address. The user can still open it.
  img: ({ src, alt }) => {
    const label = alt?.trim() || "Picture";
    return typeof src === "string" && src ? <a href={src} target="_blank" rel="noopener noreferrer nofollow" title={src}>{label} ↗</a> : <>{label}</>;
  },
  table: ({ children }) => <div className="md-table" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
};

function Markdown({ text }: { text: string }) {
  const { lang, rtl } = scriptOf(text);
  return (
    <div className="md" lang={lang} dir={rtl ? "rtl" : undefined}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  );
}

export default memo(Markdown);
