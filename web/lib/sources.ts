// Web sources that come with an answer, and how they are saved with it.
export type Source = { title: string; url: string };

const TAG = "<<<TAIZU_SOURCES ";

export function withSources(text: string, sources?: Source[]): string {
  return sources?.length ? `${text}\n\n${TAG}${JSON.stringify(sources)}>>>` : text;
}

export function splitSources(content: string): { text: string; sources?: Source[] } {
  const i = content.lastIndexOf(TAG);
  if (i < 0) return { text: content };
  try {
    const raw = JSON.parse(content.slice(i + TAG.length, content.lastIndexOf(">>>")));
    const sources = (Array.isArray(raw) ? raw : []).filter((s) => typeof s?.url === "string" && /^https?:\/\//.test(s.url));
    return { text: content.slice(0, i).trimEnd(), sources };
  } catch {
    return { text: content.slice(0, i).trimEnd() };
  }
}

// Models have habits of their own: 【1】, 【1†L3-L5】 or [1, 2] all mean the same as [1] and [2].
const numbered = (text: string) =>
  text.replace(/【(\d{1,2}(?:\s*,\s*\d{1,2})*)(?:†[^】]*)?】/g, "[$1]").replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})+)\](?!\()/g, (_m, all: string) => all.split(",").map((n) => `[${n.trim()}]`).join(""));

// Turns [1] into a link named after the site. A number with no matching source is removed: it would point nowhere.
export function linkCitations(text: string, sources?: Source[]): string {
  if (!sources?.length) return text;
  return numbered(text).replace(/ ?\[(\d{1,2})\](?!\()/g, (_m, n) => {
    const s = sources[Number(n) - 1];
    return s ? ` [[${n} ${siteName(s.url)}]](${encodeURI(decodeURI_(s.url)).replace(/\(/g, "%28").replace(/\)/g, "%29")})` : "";
  });
}

function decodeURI_(u: string): string {
  try { return decodeURI(u); } catch { return u; }
}

// The sources an answer really used. If it named none, everything the search found.
export function usedSources(text: string, sources: Source[]): { cited: boolean; list: Source[] } {
  const nums = new Set(Array.from(numbered(text).matchAll(/\[(\d{1,2})\]/g), (m) => Number(m[1])));
  const list = sources.filter((_s, i) => nums.has(i + 1));
  return list.length ? { cited: true, list } : { cited: false, list: sources };
}

const NAMES: Record<string, string> = {
  "bbc.com": "BBC", "bbc.co.uk": "BBC", "cnn.com": "CNN", "dawn.com": "Dawn", "geo.tv": "Geo News", "arynews.tv": "ARY News", "samaa.tv": "Samaa TV",
  "thenews.com.pk": "The News", "tribune.com.pk": "Express Tribune", "nation.com.pk": "The Nation", "brecorder.com": "Business Recorder", "app.com.pk": "APP",
  "aljazeera.com": "Al Jazeera", "nytimes.com": "New York Times", "theguardian.com": "The Guardian", "washingtonpost.com": "Washington Post", "apnews.com": "AP News",
  "espncricinfo.com": "ESPNcricinfo", "youtube.com": "YouTube", "github.com": "GitHub", "stackoverflow.com": "Stack Overflow", "linkedin.com": "LinkedIn",
  "techcrunch.com": "TechCrunch", "theverge.com": "The Verge", "who.int": "WHO", "nih.gov": "NIH", "imf.org": "IMF", "worldbank.org": "World Bank", "un.org": "UN",
};

export function domain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

// "https://en.wikipedia.org/wiki/X" → "Wikipedia"
export function siteName(url: string): string {
  const host = domain(url);
  if (!host) return "Source";
  const parts = host.split(".");
  // example.co.uk and example.com.pk keep three parts, example.com two.
  const two = parts.length > 2 && parts[parts.length - 1].length === 2 && /^(co|com|org|net|gov|edu|gob|ac)$/.test(parts[parts.length - 2]);
  const root = parts.slice(two ? -3 : -2);
  const known = NAMES[root.join(".")];
  if (known) return known;
  const word = root[0].replace(/[^\p{L}\p{N}-]/gu, "");
  return word.length <= 3 ? word.toUpperCase() : word.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
