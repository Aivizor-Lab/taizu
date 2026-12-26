// Reads attachments in the browser. Files are never uploaded as files:
// PDFs and text are turned into text here, images are resized here.

export type Attachment = {
  id: string;
  kind: "image" | "doc";
  name: string;
  dataUrl?: string; // images, only while this page is open
  text?: string; // documents
  cutout?: boolean; // the image has a see-through background
  note?: string; // e.g. "first 60,000 characters"
};

export const MAX_FILES = 4;
const MAX_DOC_CHARS = 60_000;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|html?|css|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rs|rb|php|swift|kt|sql|sh|log|ini|toml)$/i;
export const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.csv,.json,.py,.js,.ts,.tsx,.jsx,.html,.css,.java,.c,.cpp,.go,.rs,.sql,.xml,.yaml,.yml,.log";

let seq = 0;
const id = () => `f${Date.now().toString(36)}${seq++}`;

// True when a fair part of the picture is see-through (a logo or cut-out, not just rounded corners).
function seeThrough(c: HTMLCanvasElement): boolean {
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(c, 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 40) clear++;
  return clear > 64 * 64 * 0.08;
}

async function resizeImage(file: File): Promise<{ dataUrl: string; cutout: boolean }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  // JPEG would turn a see-through background black, so cut-outs stay PNG.
  if (!/jpe?g$/i.test(file.type) && seeThrough(c)) {
    const png = c.toDataURL("image/png");
    if (png.length < 6_000_000) return { dataUrl: png, cutout: true };
  }
  const flat = document.createElement("canvas");
  flat.width = c.width;
  flat.height = c.height;
  const g = flat.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(c, 0, 0);
  return { dataUrl: flat.toDataURL("image/jpeg", 0.85), cutout: false };
}

async function pdfText(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  let text = "";
  for (let i = 1; i <= doc.numPages && text.length < MAX_DOC_CHARS; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map((it) => ("str" in it ? it.str : "")).join(" ").replace(/\s+/g, " ").trim() + `\n\n`;
  }
  const pages = doc.numPages;
  await task.destroy();
  return { text, pages };
}

export async function readFile(file: File): Promise<Attachment> {
  if (file.size > MAX_INPUT_BYTES) throw new Error(`${file.name} is larger than 20 MB.`);
  if (file.type.startsWith("image/")) {
    return { id: id(), kind: "image", name: file.name || "image", ...(await resizeImage(file)) };
  }
  let text = "";
  let note: string | undefined;
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const r = await pdfText(file);
    text = r.text;
    if (!text.trim()) throw new Error(`${file.name} has no readable text (it may be a scanned PDF).`);
    note = `${r.pages} page${r.pages === 1 ? "" : "s"}`;
  } else if (file.type.startsWith("text/") || TEXT_EXT.test(file.name)) {
    text = await file.text();
  } else {
    throw new Error(`${file.name}: this file type isn't supported yet. Try PDF, text, code or an image.`);
  }
  if (text.length > MAX_DOC_CHARS) {
    text = text.slice(0, MAX_DOC_CHARS);
    note = `${note ? note + ", " : ""}first 60,000 characters`;
  }
  return { id: id(), kind: "doc", name: file.name, text, note };
}

// --- How a message with files is saved and sent ---
const FILE_OPEN = (name: string) => `\n\n<<<TAIZU_FILE ${name}>>>\n`;
const FILE_CLOSE = "\n<<<END_FILE>>>";
const IMAGE_TAG = (name: string) => `\n\n<<<TAIZU_IMAGE ${name}>>>`;

// Text to store in the chat history (documents included, images as a name only).
export function storedContent(text: string, files: Attachment[]): string {
  let out = text;
  for (const f of files) {
    out += f.kind === "doc" ? FILE_OPEN(f.name) + (f.text ?? "") + FILE_CLOSE : IMAGE_TAG(f.name);
  }
  return out;
}

// Reverse of storedContent, for chats opened later.
export function parseStored(content: string): { text: string; files: Attachment[] } {
  const files: Attachment[] = [];
  const re = /\n\n<<<TAIZU_FILE (.+?)>>>\n([\s\S]*?)\n<<<END_FILE>>>|\n\n<<<TAIZU_IMAGE (.+?)>>>/g;
  const text = content.replace(re, (_m, docName, docText, imgName) => {
    if (docName) files.push({ id: id(), kind: "doc", name: docName, text: docText });
    else files.push({ id: id(), kind: "image", name: imgName });
    return "";
  });
  return { text: text.trim(), files };
}

// What the model reads: documents as text, images as pictures (only those still in memory).
export function modelContent(text: string, files: Attachment[]):
  string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] {
  let t = text || (files.length ? "Please look at the attached file." : "");
  for (const f of files) {
    if (f.kind === "doc") t += `\n\n[File: ${f.name}]\n"""\n${f.text ?? ""}\n"""`;
    else if (!f.dataUrl) t += `\n\n[An image named ${f.name} was shared earlier.]`;
  }
  const imgs = files.filter((f) => f.kind === "image" && f.dataUrl);
  if (!imgs.length) return t;
  return [{ type: "text", text: t }, ...imgs.map((f) => ({ type: "image_url" as const, image_url: { url: f.dataUrl! } }))];
}
