import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/InfoPage";

export const metadata: Metadata = {
  title: { absolute: "About TAIZU AI, the free AI assistant by AIVIZOR" },
  description: "What TAIZU AI does, how it chooses an AI model for each question, what Safe mode means, and who makes it: AIVIZOR, founded by Muhammad Ali Raza.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <InfoPage title="About TAIZU AI" sub="One assistant. The right AI model for every question.">
      <p><b>TAIZU AI is a free AI assistant by AIVIZOR.</b> Different AI models are good at different things. TAIZU looks at what you ask, sends it to a model that suits it, and moves to another one if the first is slow or busy. You just ask, in any language.</p>
      <h2>What you can do</h2>
      <ul>
        <li><b>Chat</b> about anything, attach images, PDFs and text files, and search the web with sources.</li>
        <li><b>Code</b> an app, page or game and run it right beside the chat.</li>
        <li><b>Image:</b> describe a picture and download the ones you like.</li>
        <li><b>Canvas:</b> write letters, reports and essays, edit them, and download Word or PDF.</li>
        <li><b>Memory:</b> TAIZU can remember what you tell it. You can see it, delete it, or turn it off.</li>
      </ul>
      <h2>Privacy you can choose</h2>
      <p>Safe mode uses only AI providers whose terms say they don&apos;t train on what you send. Temporary chats are never saved to your account. The details are in our <a href="/privacy">Privacy Policy</a>.</p>
      <h2>Meet Zu</h2>
      <p>Zu is TAIZU&apos;s mascot, a fennec fox with red glasses. He thinks along with you, opens his laptop when you code and puts on a beret when you paint.</p>
      <h2>Who makes it</h2>
      <p>TAIZU AI is made by <Link href="/aivizor">AIVIZOR</Link>, which builds AI products for everyday problems. TAIZU AI is its first product.</p>
      <p>AIVIZOR was founded by <b>Muhammad Ali Raza</b>, an AI engineer from Pakistan.</p>
    </InfoPage>
  );
}
