import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/InfoPage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <InfoPage title="This page doesn't exist" sub="The link may be old or mistyped.">
      <p>Start from the <Link href="/">TAIZU home page</Link>. If you opened a shared chat, ask for the link again.</p>
    </InfoPage>
  );
}
