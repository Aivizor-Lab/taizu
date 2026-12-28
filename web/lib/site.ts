// Public facts about the site, in one place. Change SITE_URL when a domain is bought (NEXT_PUBLIC_SITE_URL in Vercel).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://taizu-six.vercel.app").replace(/\/$/, "");
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "aivizorlab@gmail.com";
export const UPDATED = "26 December 2026";

// AIVIZOR's public accounts. Shown on /aivizor; search engines read them as "the same organization".
export const PROFILES = [
  { name: "LinkedIn", url: "https://www.linkedin.com/company/139454017" },
  { name: "Instagram", url: "https://www.instagram.com/aivizorlab/" },
  { name: "TikTok", url: "https://www.tiktok.com/@aivizor" },
];

// Who makes TAIZU AI and what it is, for search engines and AI assistants (schema.org).
export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/aivizor#organization`,
  name: "AIVIZOR",
  url: `${SITE_URL}/aivizor`,
  logo: `${SITE_URL}/aivizor-logo.png`,
  description: "AIVIZOR builds AI products for everyday problems.",
  email: CONTACT_EMAIL,
  founder: { "@type": "Person", name: "Muhammad Ali Raza", jobTitle: "AI engineer" },
  sameAs: [...PROFILES.map((p) => p.url), "https://github.com/Aivizor-Lab"],
};
export const PRODUCT = {
  "@type": "WebApplication",
  "@id": `${SITE_URL}/#app`,
  name: "TAIZU AI",
  alternateName: "TAIZU",
  url: SITE_URL,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any (web browser)",
  description: "TAIZU AI is a free AI assistant by AIVIZOR. It picks the right AI model for each question.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};
