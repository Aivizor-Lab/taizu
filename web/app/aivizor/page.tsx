import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/InfoPage";
import JsonLd from "@/components/JsonLd";
import { AivizorLogo } from "@/components/AivizorLogo";
import { CONTACT_EMAIL, ORGANIZATION, PRODUCT, PROFILES } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "AIVIZOR: AI products for everyday problems" },
  description: "AIVIZOR builds AI products for everyday problems. Its first product is TAIZU AI, a free AI assistant that picks the right AI model for each question.",
  alternates: { canonical: "/aivizor" },
  openGraph: { siteName: "AIVIZOR", type: "website" },
};

export default function Aivizor() {
  return (
    <InfoPage title="AIVIZOR" sub="AI products for everyday problems." mark={<AivizorLogo className="aivizor-mark" role="img" aria-label="AIVIZOR logo" />}>
      <JsonLd data={{ "@graph": [ORGANIZATION, { ...PRODUCT, creator: { "@id": ORGANIZATION["@id"] } }] }} />
      <p>AIVIZOR builds AI products that solve real problems. Every project starts the same way: we take one real problem, build a product for it, and launch it here.</p>
      <h2>Our first product: TAIZU AI</h2>
      <p>Many of us use one AI to write, another to code, another to search and another for pictures. <b>TAIZU AI</b> is a free AI assistant that brings that work into one place. You ask, and it picks the right AI model for each question.</p>
      <p><Link href="/">Try TAIZU AI</Link> in your browser, or read <Link href="/about">what it can do</Link>.</p>
      <h2>What comes next</h2>
      <p>More products, each for a different everyday problem. If there is one you want solved, write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and tell us what wastes your time.</p>
      <h2>Who is behind it</h2>
      <p>AIVIZOR was founded by <b>Muhammad Ali Raza</b>, an AI engineer from Pakistan.</p>
      <h2>Follow AIVIZOR</h2>
      <ul>{PROFILES.map((p) => <li key={p.name}><a href={p.url} rel="me">{p.name}</a></li>)}</ul>
    </InfoPage>
  );
}
