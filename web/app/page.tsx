import type { Metadata } from "next";
import TaizuApp from "@/components/TaizuApp";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Tells search engines what TAIZU AI is and who makes it.
const about = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "TAIZU AI",
  alternateName: "TAIZU",
  url: SITE_URL,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any (web browser)",
  description: "An AI assistant that picks the right AI model for every question.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  creator: { "@type": "Organization", name: "AIVIZOR", founder: { "@type": "Person", name: "Muhammad Ali Raza", jobTitle: "AI engineer" } },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replace(/</g, "\\u003c") }} />
      <TaizuApp />
    </>
  );
}
