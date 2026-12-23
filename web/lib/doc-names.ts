// Title and file name of a document. Kept apart from docx.ts so the Word library loads only when needed.
export function titleOf(markdown: string): string {
  const h = /^#{1,3}\s+(.+)$/m.exec(markdown)?.[1] ?? markdown.split("\n").find((l) => l.trim())?.slice(0, 60) ?? "TAIZU document";
  return h.replace(/[*_`#]/g, "").trim();
}

export function fileName(title: string, ext: string): string {
  return `${title.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "taizu-document"}.${ext}`;
}
