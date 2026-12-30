"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Logo } from "./Logo";
import { QuietLight } from "./Light";
import Markdown from "./Markdown";
import { loadSharedChat, CONTINUE_KEY, type SharedRow } from "@/lib/supabase";
import { parseStored } from "@/lib/files";
import { splitSources, linkCitations } from "@/lib/sources";
import Sources from "./Sources";

// Read-only view of a chat its owner chose to share.
export default function SharedChat() {
  const { token } = useParams<{ token: string }>();
  const [rows, setRows] = useState<SharedRow[] | null>(null);
  const [failed, setFailed] = useState<"" | "load" | "key">("");

  useEffect(() => {
    let live = true;
    loadSharedChat(token + window.location.hash)
      .then((r) => { if (live) setRows(r); })
      .catch((e) => { if (live) setFailed(e instanceof Error && e.message === "no-share-key" ? "key" : "load"); });
    return () => { live = false; };
  }, [token]);

  const title = rows?.[0]?.title;

  return (
    <>
      <div className="bg" />
      <QuietLight />
      <div className="share-page">
      <header className="share-top">
        <Link href="/" className="share-brand" aria-label="TAIZU home"><Logo weight={9} className="share-logo" aria-hidden="true" /><b>TAIZU</b></Link>
        <Link href="/" className="btn">Try TAIZU AI</Link>
      </header>
      <main className="share-body">
        {failed === "key" ? (
          <p className="share-note">This link is incomplete or out of date. Ask the person who shared it to copy the link again from TAIZU.</p>
        ) : failed ? (
          <p className="share-note">This chat couldn&apos;t be loaded. Check your connection and try again.</p>
        ) : rows === null ? (
          <p className="share-note">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="share-note">This link doesn&apos;t work any more. The owner may have stopped sharing it.</p>
        ) : (
          <>
            <h1>{title}</h1>
            <p className="share-sub">A chat shared from TAIZU · read only</p>
            <div className="share-thread">
              {rows.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="msg u glass">
                    {parseStored(m.content).files.map((f) => <span key={f.id} className="chip doc"><span className="chip-name">{f.name}</span></span>)}
                    {parseStored(m.content).text}
                  </div>
                ) : (
                  <div key={i} className="msg a">
                    {m.model && <div className="badge"><span className="dot" />{m.model}</div>}
                    <Markdown text={linkCitations(splitSources(m.content).text, splitSources(m.content).sources)} />
                    {!!splitSources(m.content).sources?.length && <Sources text={splitSources(m.content).text} sources={splitSources(m.content).sources!} />}
                  </div>
                ),
              )}
            </div>
            <div className="share-continue">
              <Link
                href="/"
                className="btn glass"
                onClick={() => { try { sessionStorage.setItem(CONTINUE_KEY, token + window.location.hash); } catch {} }}
              >
                Continue this chat
              </Link>
              <span>Sign in to keep talking. A copy goes into your account.</span>
            </div>
          </>
        )}
      </main>
      </div>
    </>
  );
}
