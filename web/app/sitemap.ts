import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/privacy", "/terms"].map((p) => ({ url: `${SITE_URL}${p || "/"}`, lastModified: "2026-12-23" }));
}
