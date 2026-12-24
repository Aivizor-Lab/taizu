// Public facts about the site, in one place. Change SITE_URL when a domain is bought (NEXT_PUBLIC_SITE_URL in Vercel).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://taizu-six.vercel.app").replace(/\/$/, "");
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "aivizorlab@gmail.com";
export const UPDATED = "24 December 2026";
