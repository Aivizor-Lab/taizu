"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconSearch } from "./icons";
import { country } from "@/lib/api";
import { languages, likelyLanguages, type Language } from "@/lib/answer-language";

/** All answer languages with a search box. "" stands for the language of the user's message. */
export default function LanguagePicker({ value, onPick }: { value: string; onPick: (name: string) => void }) {
  const [find, setFind] = useState("");
  const [place, setPlace] = useState("");
  useEffect(() => { country().then(setPlace); }, []);
  // With a real keyboard, typing can start at once. A phone's keyboard would cover the list.
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (matchMedia("(hover: hover)").matches) box.current?.focus({ preventScroll: true }); }, []);
  const likely = useMemo(() => likelyLanguages(place), [place]);
  const q = find.trim().toLowerCase();
  const rest = languages().filter((l) => (q ? l.name.toLowerCase().includes(q) || l.own.toLowerCase().includes(q) : !likely.includes(l) && !likely.some((x) => x.name === l.name)));

  const row = (l: Language) => (
    <button type="button" key={l.name} role="radio" aria-checked={value === l.name} onClick={() => onPick(l.name)}>
      <b>{l.name}</b>{l.own && l.own !== l.name && <small lang="und" dir="auto">{l.own}</small>}{l.early && <em>Early</em>}{value === l.name && <IconCheck />}
    </button>
  );
  return (
    <div className="langs">
      <label className="search">
        <IconSearch />
        <input ref={box} placeholder="Search languages" aria-label="Search languages" value={find} onChange={(e) => setFind(e.target.value)} />
      </label>
      <div className="lang-list" role="radiogroup" aria-label="Answer language">
        {!q && (
          <>
            <button type="button" role="radio" aria-checked={!value} onClick={() => onPick("")}><b>Automatic</b><small>As you write</small>{!value && <IconCheck />}</button>
            {likely.map(row)}
            <hr />
          </>
        )}
        {rest.map(row)}
        {q && !rest.length && <p className="empty">No language matches.</p>}
        {(!q || rest.some((l) => l.early)) && <p className="lang-note"><em>Early</em> TAIZU understands these languages, but still makes more mistakes in them.</p>}
      </div>
    </div>
  );
}
