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

// Turns [1] into a link to source 1, so the numbers in an answer can be clicked.
export function linkCitations(text: string, sources?: Source[]): string {
  if (!sources?.length) return text;
  return text.replace(/\[(\d{1,2})\](?!\()/g, (m, n) => {
    const s = sources[Number(n) - 1];
    return s ? `[[${n}]](${s.url})` : m;
  });
}

export function domain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

// Questions that clearly need fresh facts: TAIZU searches the web for these by itself.
const FRESH = /\b(news|headlines?|today'?s?|tonight|yesterday|this week|latest|current(ly)?|right now|live|price of|prices?|rate|exchange rate|weather|forecast|score|match|result|election|stock|crypto|bitcoin|trending|aaj|abhi|kal ka|khabar|khabrain|taza|halaat|mausam|qeemat|rate kya)\b|\b20(2[6-9]|3\d)\b/i;
export function needsFreshFacts(text: string): boolean {
  return FRESH.test(text);
}
