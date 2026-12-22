import { Suspense } from "react";
import type { Metadata } from "next";
import SharedChat from "@/components/SharedChat";

export const metadata: Metadata = {
  title: "Shared chat · TAIZU",
  robots: { index: false, follow: false },
};

export default function SharePage() {
  return (
    <Suspense>
      <SharedChat />
    </Suspense>
  );
}
