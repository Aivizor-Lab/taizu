import type { Metadata } from "next";
import InfoPage from "@/components/InfoPage";

export const metadata: Metadata = {
  title: "About",
  description: "TAIZU AI is an assistant by AIVIZOR that picks the right AI model for every question. Founded by Muhammad Ali Raza, AI engineer from Pakistan.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <InfoPage title="About TAIZU AI" sub="One assistant. The right AI model for every question.">
      <p>Different AI models are good at different things. TAIZU looks at what you ask, sends it to a model that suits it, and moves to another one if the first is slow or busy. You just ask, in any language.</p>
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
      <p>TAIZU is a project of <b>AIVIZOR</b>, a brand working on AI and, in the future, smart glasses and gadgets.</p>
      <p>It was founded by <b>Muhammad Ali Raza</b>, an AI engineer from Pakistan.</p>
    </InfoPage>
  );
}
