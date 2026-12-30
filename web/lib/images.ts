import type { Attachment } from "./files";
import { askOnce, country as userCountry } from "./api";

export type ImageSize = "square" | "portrait" | "landscape";

// Clear requests to make a picture (not questions about a picture).
const MAKE = /\b(draw|generate|create|make|paint|design|render|sketch)\b[^.?!]{0,40}\b(image|picture|photo|drawing|painting|illustration|logo|wallpaper|poster|art|artwork|icon)\b|\b(tasveer|tasweer|tasvir|image|picture|photo)\b[^.?!]{0,30}\b(bana|banao|banado|bana do|bnao|bna do)\b/i;
// The same in the letters of other languages: a voice note comes in those.
const MAKE_TOO = new RegExp([
  "(?:تصویر|تصوير|فوٹو|فوٽو|لوگو|پوسٹر|خاکہ|انځور|عکس|نقاشی)[^.?!۔؟]{0,40}(?:بناؤ|بناو|بنائیں|بنا د(?:و|یں|یجیے)|بݨاؤ|بݨا (?:ݙیو|ڈیو|دیو)|بنڑاؤ|بݨا ݙے|ٺاهيو|ٺاهي ڏيو|جوړ(?:ه)? کړ|رسم کړ|بساز|بکش|طراحی کن)",
  "(?:ارسم|صمم|أنشئ|اصنع|ولّد)[^.?!؟]{0,40}(?:صورة|شعار|رسمة|ملصق)|ارسم لي",
  "(?:तस्वीर|चित्र|फोटो|फ़ोटो|लोगो|पोस्टर)[^.?!।]{0,40}बना(?:ओ|एं|इए|इये| दो| दें| दीजिए)", "(?:ਤਸਵੀਰ|ਫੋਟੋ|ਲੋਗੋ)[^.?!।]{0,40}ਬਣਾ(?:ਓ|ਉ| ਦਿਓ| ਦੇ)",
  "(?:画|生成|制作|設計|设计)(?:一|个|個|张|張|幅)[^。？！]{0,30}(?:图|圖|画|畫|海报|海報|标志|標誌)|(?:絵|イラスト|画像)を(?:描|作|生成)", "нарисуй",
  "\\b(?:(?:dibuja|crea|haz|genera)(?:me)?|dessine|crée|génère|fais|zeichne|erstelle|desenhe|crie|gere|disegna(?:mi)?|gambarkan|buat(?:kan)?)(?!\\p{L})[^.?!]{0,40}\\b(?:imagen|dibujo|image|dessin|bild|logo|poster|póster|imagem|desenho|immagine|disegno|gambar|affiche|cartel|cartaz)\\b",
].join("|"), "iu");
export function wantsImage(text: string): boolean {
  return MAKE.test(text) || MAKE_TOO.test(text);
}

// --- Changing a picture the user gave ---
// Questions about a picture, or text wanted from it, go to a normal answer.
const ABOUT = /^\s*(what|who|whose|why|how|where|when|which|is(?! (ka|ki|ke|ko|pe|par|me|mein|se|logo|image|picture|photo|pic|tasveer)\b)|are|does|do|did|explain|describe|read|translate|tell|solve|kya|kia|kon|kaun|kahan|kyun|kaise)\b|\b(summary|summari[sz]e|caption|captions|description|describe|explain|translate|transcribe|extract|essay|email|letter|code|html|website|web ?page|app|table|list|spreadsheet|steps|ideas|suggest|feedback|review|rate|hashtags?|recipe|bio)\b/i;
const CHANGE = /\b(make|create|generate|design|change|replace|remove|erase|delete|add|put|place|insert|edit|modify|turn|convert|transform|restyle|recolou?r|colou?r|paint|draw|redraw|enhance|improve|upscale|fix|brighten|darken|lighten|blur|crop|resize|use|give|set|want|need)\b|\b(bana(o|do|dain|dein|ye|yein)?|bna(o|do)?|laga(o|do|dain|dein|ye)?|lga(o|do)?|badal(o|do|dain|dein)?|hata(o|do|dain|dein)?|kar ?(do|dain|dein)|kr ?(do|dain|dein)|krdo|kardo|chahiye|chahye)\b/i;
const PART = /\b(background|backdrop|bg|image|picture|photo|pic|logo|profile|pfp|dp|poster|banner|cover|thumbnail|wallpaper|post|story|flyer|sticker|icon|style|colou?rs?|sky|light(ing)?|shadow|glow|text|cartoon|anime|painting|sketch|watercolou?r|3d|neon|tasveer|tasweer|tasvir|rang|peeche|piche)\b/i;
const BACKDROP = /\b(background|backdrop|bg|behind|profile|pfp|dp|poster|banner|cover|thumbnail|wallpaper|post|story|peeche|piche)\b/i;
const RESHAPE = /\b(colou?rs?|style|shape|font|letters?|lines?)\b[^.?!]{0,12}\b(of|in|on)\b[^.?!]{0,12}\blogo\b|\blogo('s)?\b[^.?!]{0,12}\b(colou?r|style|shape|font)\b|\b(redesign|redraw|recolou?r|restyle)\b/i;
const REFERS = /\b(it|its|this|that|these|same|again|background|backdrop|bg|image|picture|photo|pic|logo|isko|isse|isay|isy|is|iska|iski|usko|wohi|wahi|tasveer|rang)\b/i;
const FRESH = /\b(new|another|different) (image|picture|photo|logo|drawing)\b/i;

export const asksAbout = (text: string) => !text.trim() || ABOUT.test(text);
/** An attached picture should be changed or used in a new one. */
export const wantsEdit = (text: string) => !asksAbout(text) && CHANGE.test(text) && PART.test(text);
/** A follow-up about the picture TAIZU just made. */
export const wantsChange = (text: string) => !asksAbout(text) && !FRESH.test(text) && text.length < 300 && CHANGE.test(text) && REFERS.test(text);
/** Only something new behind a cut-out: the cut-out itself must stay exactly as it is. */
export const wantsBackdrop = (text: string) => BACKDROP.test(text) && !RESHAPE.test(text) && !/\b(remove|erase|delete|hata\w*)\b/i.test(text);

/** The shape asked for in words, or the chosen one. */
export function shapeFor(text: string, chosen: ImageSize): ImageSize {
  if (/\b(square|1 ?[:x×] ?1|2 ?[:x×] ?2|profile|pfp|dp)\b/i.test(text)) return "square";
  if (/\b(story|stories|reel|portrait|vertical|9 ?[:x×] ?16|3 ?[:x×] ?4|phone wallpaper)\b/i.test(text)) return "portrait";
  if (/\b(landscape|horizontal|wide|banner|cover|thumbnail|16 ?[:x×] ?9|4 ?[:x×] ?3|desktop wallpaper)\b/i.test(text)) return "landscape";
  return chosen;
}

async function open(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { throw new Error("That picture couldn't be opened. Try a PNG or JPG."); }
  return img;
}

function sheet(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return { c, g: c.getContext("2d", { willReadFrequently: true })! };
}

// The image model takes pictures under 512 x 512.
async function small(src: string): Promise<string> {
  const img = await open(src);
  const k = Math.min(1, 508 / Math.max(img.naturalWidth, img.naturalHeight));
  const { c, g } = sheet(img.naturalWidth * k, img.naturalHeight * k);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  return src.startsWith("data:image/png") ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.92);
}

// Puts the user's own cut-out, pixel for pixel, on the new background.
async function layOver(backdrop: string, cutout: string): Promise<string> {
  const [back, top] = await Promise.all([open(backdrop), open(cutout)]);
  const w = back.naturalWidth || 1024, h = back.naturalHeight || 1024;
  // Find the drawn part, so empty margins in the file don't push it off centre.
  const probe = sheet(top.naturalWidth, top.naturalHeight);
  probe.g.drawImage(top, 0, 0);
  const px = probe.g.getImageData(0, 0, probe.c.width, probe.c.height).data;
  let x0 = probe.c.width, y0 = probe.c.height, x1 = -1, y1 = -1, lum = 0, seen = 0;
  for (let y = 0; y < probe.c.height; y++) for (let x = 0; x < probe.c.width; x++) {
    const i = (y * probe.c.width + x) * 4;
    if (px[i + 3] < 12) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (px[i + 3] > 128) { lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; seen++; }
  }
  if (x1 < 0) throw new Error("That picture looks empty. Try another file.");
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  // Fits inside a round profile picture too.
  const k = Math.min((w * 0.66) / cw, (h * 0.56) / ch);
  const { c, g } = sheet(w, h);
  g.imageSmoothingQuality = "high";
  g.drawImage(back, 0, 0, w, h);
  // A soft shade in the middle keeps the cut-out easy to see: dark behind bright ones, light behind dark ones.
  const tone = seen && lum / seen < 60 ? "255,255,255" : "0,0,0";
  const shade = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(cw, ch) * k * 0.75);
  shade.addColorStop(0, `rgba(${tone},0.38)`);
  shade.addColorStop(1, `rgba(${tone},0)`);
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  g.drawImage(top, x0, y0, cw, ch, (w - cw * k) / 2, (h - ch * k) / 2, cw * k, ch * k);
  return c.toDataURL("image/png");
}

export type Made = { image: string; model: string; cutout?: Attachment };

export async function makeImage(prompt: string, size: ImageSize, from: Attachment[] = [], safe = false): Promise<Made> {
  const cutout = from.length === 1 && from[0].cutout && wantsBackdrop(prompt) ? from[0] : undefined;
  const pictures = await Promise.all(from.map((f) => small(f.dataUrl!)));
  const country = pictures.length && !safe ? (await userCountry()) || undefined : undefined;
  const out = await askOnce<Made>("/image", { prompt: prompt.slice(0, 2000), size, ...(pictures.length ? { pictures, layer: Boolean(cutout), safe, country } : {}) });
  return cutout ? { ...out, image: await layOver(out.image, cutout.dataUrl!), cutout } : out;
}

// Saved chats keep only a note: pictures are not stored on TAIZU's servers.
export const GEN_TAG = "<<<TAIZU_IMAGE_MADE>>>";
