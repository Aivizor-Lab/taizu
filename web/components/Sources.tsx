import { siteName, usedSources, type Source } from "@/lib/sources";

// Where an answer's facts came from: the site's name and the page's title. Tapping a card opens the page.
export default function Sources({ text, sources }: { text: string; sources: Source[] }) {
  const { cited, list } = usedSources(text, sources);
  return (
    <section className="sources" aria-label="Sources">
      <h4>{cited ? "Sources" : "Found on the web"}</h4>
      <ul>
        {list.map((s, i) => {
          const name = siteName(s.url);
          return (
            <li key={s.url + i}>
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">
                <span className="src-top"><i aria-hidden="true">{name.charAt(0)}</i><b>{name}</b></span>
                <span className="src-title">{/^https?:\/\//.test(s.title) ? "Open page" : s.title}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
