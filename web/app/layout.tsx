import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Funnel_Display, Inter } from "next/font/google";
import "./globals.css";
import { SITE_URL } from "@/lib/site";
import { THEME_BG } from "@/lib/theme";
import { ThemeScript, ThemeWatcher } from "@/components/Theme";
import Light from "@/components/Light";
import { LensPages } from "@/components/LensLink";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headlines only: round letters, like TAIZU's lenses.
const display = Funnel_Display({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "TAIZU AI: a free AI assistant by AIVIZOR", template: "%s · TAIZU AI" },
  description: "TAIZU AI is a free AI assistant by AIVIZOR. It picks the right AI model for each question. Chat, code, make images, search the web and write documents in one place.",
  applicationName: "TAIZU AI",
  openGraph: { siteName: "TAIZU AI", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_BG.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_BG.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable} h-full antialiased`} data-theme="dark" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body><ThemeWatcher /><Light /><Suspense fallback={null}><LensPages /></Suspense>{children}</body>
    </html>
  );
}
