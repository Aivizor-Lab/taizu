import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = { "/": "2026-12-29", "/about": "2026-12-29", "/aivizor": "2026-12-29", "/privacy": "2026-12-26", "/terms": "2026-12-26" };
  return Object.entries(pages).map(([path, lastModified]) => ({ url: `${SITE_URL}${path}`, lastModified }));
}
