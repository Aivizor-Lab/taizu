import Link from "./LensLink";
import { Logo } from "./Logo";
import { QuietLight } from "./Light";
import { ThemeSwitch } from "./Theme";
import { CONTACT_EMAIL } from "@/lib/site";

// Frame for plain reading pages: About, Privacy, Terms, AIVIZOR.
export default function InfoPage({ title, sub, mark, children }: { title: string; sub?: string; mark?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <div className="bg" />
      <QuietLight />
      <div className="share-page">
        <header className="share-top">
          <Link href="/" className="share-brand" aria-label="TAIZU home"><Logo weight={9} className="share-logo" aria-hidden="true" /><b>TAIZU</b></Link>
          <Link href="/" className="btn">Try TAIZU AI</Link>
        </header>
        <main className="share-body info">
          {mark}
          <h1>{title}</h1>
          {sub && <p className="share-sub">{sub}</p>}
          {children}
          <nav className="info-nav" aria-label="More pages">
            <Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/aivizor">AIVIZOR</Link>
            <ThemeSwitch />
          </nav>
        </main>
      </div>
    </>
  );
}

export function Contact() {
  return CONTACT_EMAIL
    ? <p>Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    : <p>TAIZU is in early preview. A contact address will be published here before the public launch.</p>;
}
