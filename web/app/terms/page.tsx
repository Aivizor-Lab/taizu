import type { Metadata } from "next";
import InfoPage, { Contact } from "@/components/InfoPage";
import { UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The rules for using TAIZU AI, in plain words.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <InfoPage title="Terms of Use" sub={`Last updated ${UPDATED}`}>
      <p>These terms are an agreement between you and TAIZU, a project of AIVIZOR run by Muhammad Ali Raza in Pakistan. By using TAIZU, you accept them. If you don&apos;t agree, please don&apos;t use it.</p>
      <h2>Who can use TAIZU</h2>
      <p>You must be 18 or older. Keep your Google account safe; you are responsible for what happens in your TAIZU account.</p>
      <h2>AI makes mistakes</h2>
      <p>Answers can be wrong, out of date or incomplete, even when they sound sure. Check anything important. TAIZU is not a doctor, lawyer or financial adviser, and its answers don&apos;t replace one. In an emergency, contact your local emergency services.</p>
      <p>Code made by TAIZU may have errors or security problems. Review it before you rely on it.</p>
      <h2>What you must not do</h2>
      <ul>
        <li>Break the law, or help someone else break it.</li>
        <li>Harass, threaten, deceive or impersonate people, or share their private information.</li>
        <li>Make sexual content involving minors, or intimate images of real people without their consent.</li>
        <li>Make malware, weapons, or instructions for serious harm.</li>
        <li>Attack, overload or resell TAIZU, get around its limits, or use many accounts to do so.</li>
        <li>Present AI-made content as human-made where that would mislead people or break rules.</li>
      </ul>
      <h2>Your content</h2>
      <p>What you write stays yours. As far as the law and the AI providers&apos; terms allow, what TAIZU makes for you is yours to use too. Other people may get similar answers. You give us permission to store and process your content only to run TAIZU for you. Make sure you have the right to use anything you upload.</p>
      <h2>The service</h2>
      <p>TAIZU is free at the moment and has daily limits. Models, features and limits can change, and TAIZU may sometimes be unavailable. We may pause or close accounts that break these terms. You can delete your account at any time in Settings.</p>
      <h2>Responsibility</h2>
      <p>TAIZU is provided as it is, without promises that it will always work or be correct. As far as the law allows, we are not responsible for losses that come from using it or relying on its answers. Nothing here removes rights that the law gives you and that can&apos;t be waived.</p>
      <h2>Law and changes</h2>
      <p>These terms follow the laws of Pakistan, together with any consumer protections you have where you live. If we change them, we will update the date above and tell you in the app if the change is important.</p>
      <h2>Contact</h2>
      <Contact />
    </InfoPage>
  );
}
