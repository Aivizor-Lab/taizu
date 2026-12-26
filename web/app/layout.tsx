import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { SITE_URL } from "@/lib/site";
import { THEME_BG } from "@/lib/theme";
import { ThemeScript, ThemeWatcher } from "@/components/Theme";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "TAIZU AI: one assistant, the right AI model for every question", template: "%s · TAIZU AI" },
  description: "TAIZU AI by AIVIZOR. Chat, code, make images, search the web and write documents. TAIZU picks the right AI model for every question.",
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
    <html lang="en" className={`${inter.variable} h-full antialiased`} data-theme="dark" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body><ThemeWatcher />{children}</body>
    </html>
  );
}
