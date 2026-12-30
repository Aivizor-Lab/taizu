"use client";

import { useEffect, useState } from "react";
import { usage, type Used } from "@/lib/api";

const ROWS: [keyof Used, string][] = [["chat", "Messages"], ["safe", "Messages in Safe mode"], ["image", "Pictures"], ["voice", "Voice notes"], ["web", "Web searches"]];

/** How much of today is used. The server counts, and keeps the count in the account, so it is the same on every device. */
export default function Today() {
  const [used, setUsed] = useState<Used | null>(null);
  useEffect(() => {
    let gone = false;
    usage().then((u) => { if (!gone) setUsed(u); }).catch(() => {});
    return () => { gone = true; };
  }, []);
  return (
    <section>
      <h3>Today</h3>
      <p>What you have used of your daily limit. If TAIZU couldn&apos;t answer, it isn&apos;t counted.</p>
      <ul className="today">
        {ROWS.map(([kind, label]) => {
          const [n, most] = used?.[kind] ?? [0, 0];
          return (
            <li key={kind}>
              <span>{label}</span><span>{used ? `${n} of ${most}` : "…"}</span>
              <i aria-hidden="true"><b style={{ scale: `${most ? Math.max(n && 0.02, n / most) : 0} 1` }} /></i>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
