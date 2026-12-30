import type { NextConfig } from "next";

const origin = (url: string | undefined) => { try { return new URL(url ?? "").origin; } catch { return ""; } };
const server = origin(process.env.NEXT_PUBLIC_API_URL), database = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
// If one of the addresses is missing or misspelt, the site should still work: then any https address is allowed.
const ours = server && database ? `${server} ${database} ${database.replace(/^http/, "ws")}` : "https: wss:";

// What a page of TAIZU may load and where it may send something: TAIZU's own site, its server and its database, and
// nothing else. So even if someone managed to slip a script or a hidden picture into a page, it couldn't carry chats away.
const POLICY = [
  "default-src 'self'",
  // Next.js writes small scripts into its static pages, so inline scripts have to be allowed. No other site's scripts are.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.googleusercontent.com", // the profile picture comes from Google
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' ${ours}`,
  "frame-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(), display-capture=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Content-Security-Policy", value: POLICY },
      ],
    }, {
      // Code from an answer runs in this page, inside a frame. "sandbox" takes away its origin: it can load what it likes,
      // but it can't reach TAIZU, the sign-in or anything saved in the browser. (A later rule replaces the one above.)
      source: "/run.html",
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "microphone=(), camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(), display-capture=()" },
        { key: "Content-Security-Policy", value: "sandbox allow-scripts allow-modals allow-forms allow-pointer-lock; frame-ancestors 'self'" },
      ],
    }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
