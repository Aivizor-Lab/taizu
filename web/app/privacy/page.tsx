import type { Metadata } from "next";
import InfoPage, { Contact } from "@/components/InfoPage";
import { UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What TAIZU stores, which AI providers see your messages, and how to download or delete everything.",
  alternates: { canonical: "/privacy" },
};

// Keep this page in step with the code: api/app/models.json (providers), lib/supabase.ts (what is stored).
export default function Privacy() {
  return (
    <InfoPage title="Privacy Policy" sub={`Last updated ${UPDATED}`}>
      <h2>In short</h2>
      <ul>
        <li>We don&apos;t sell your chats or your data, and we don&apos;t use them to train AI.</li>
        <li>To answer you, your messages go to an AI provider. In normal mode, some of these providers may keep them and use them to improve their products. <b>Safe mode</b> uses only providers whose terms say they don&apos;t train on them.</li>
        <li>We don&apos;t use advertising or tracking cookies.</li>
        <li>You can download your data or delete your account at any time, in Settings.</li>
      </ul>
      <p>TAIZU is a project of AIVIZOR, run by Muhammad Ali Raza in Pakistan. &quot;We&quot; means TAIZU.</p>

      <h2>What we store</h2>
      <ul>
        <li><b>Your account:</b> your name, email address and profile picture, from Google when you sign in. We never see your Google password.</li>
        <li><b>Your chats:</b> your messages, TAIZU&apos;s answers, folders, and which model answered. If you attach a PDF or text file, its text is saved with the message.</li>
        <li><b>Your memories and settings:</b> what TAIZU remembers about you, your tone, the answer language you chose, and whether memory is on.</li>
        <li><b>Your daily counts:</b> how many messages, pictures, voice notes and web searches you used, for the last seven days. Only the numbers, not what they were about.</li>
      </ul>
      <p>We do not store pictures you attach, pictures TAIZU makes, or recordings of your voice. Only a picture&apos;s name or description, and the words of a voice note you send, stay in the chat.</p>
      <p>On your device, your browser keeps you signed in and remembers small choices such as light or dark mode, the answer language, Safe mode and the sidebar width.</p>

      <h2>Who sees your messages</h2>
      <p>With each message, the AI provider that answers receives that message, recent messages in the same chat, attached text or pictures, and your saved memories if memory is on. It is also told what day and time it is for you. We don&apos;t send your email address.</p>
      <h3>Normal mode</h3>
      <p>Your message may go to any of these: Google (Gemini API), OpenRouter and the model hosts it uses, Z.ai, Groq, or Cloudflare. Best mode asks the model with the strongest answers first, which is often Google&apos;s. So that you don&apos;t wait for a slow one, TAIZU may ask two or three of them at the same time and show you one answer. We currently use free services for some of them. On Google&apos;s free service, Google may use what is sent to improve its products, and people may review it. Some model hosts behind OpenRouter may also train on it. For GLM-5.3 we only allow hosts that OpenRouter lists as keeping nothing and not training on it. <b>Please don&apos;t send secrets or sensitive personal information in normal mode.</b></p>
      <h3>Safe mode</h3>
      <p>Only Cloudflare Workers AI and Groq are used. Their terms say they don&apos;t train AI models on what is sent. Cloudflare says it keeps content only as long as needed to answer. Groq says it doesn&apos;t keep it by default, but may log some of it for up to 30 days to fix errors or investigate abuse, unless that is switched off for our account. Voice notes also go only to these two. If you have an answer read aloud, Microsoft gets its text too, as described below. Web search is off in Safe mode.</p>
      <h3>Other services</h3>
      <ul>
        <li><b>Pictures</b> are made by Cloudflare Workers AI from your description. When you ask TAIZU to change a picture, an AI provider first looks at a small copy of it to understand your request, and Cloudflare Workers AI makes the new one. In Safe mode only Cloudflare Workers AI sees it.</li>
        <li><b>Web search:</b> some questions, such as prices, weather, news or facts about people and places, start a search by themselves unless Safe mode is on. To decide this, a small AI model at Groq or Cloudflare first reads what you typed and the last few messages, but not attached files, and writes a few search words. Only those words go to Tavily, which searches the web. They can include your country, so that prices or weather fit where you are. To avoid repeating a search, our server keeps the results in memory for up to 30 minutes, without your name.</li>
        <li><b>Voice notes:</b> TAIZU records only while the voice card is open. When you press the tick or the arrow, the recording goes through our server to a speech model, which recognises the language and writes down your words: Google (Gemini API), or Cloudflare or Groq when Google is slow or isn&apos;t offered where you are. It is told your country and whether you write your language in Latin letters, but it doesn&apos;t get your chat. We don&apos;t keep the recording. On Google&apos;s free service the same applies as for messages: Google may use it to improve its products, and people may hear it. In Safe mode, only Cloudflare or Groq gets it.</li>
        <li><b>Reading aloud:</b> only when you press the speaker under an answer, its text goes through our server to a voice service: Microsoft (Azure Speech), or Google (Gemini API) when Microsoft can&apos;t read it. Microsoft says it stores neither the text nor the sound. On Google&apos;s free service the same applies as for messages. Text in Latin letters, such as Roman Urdu, is first rewritten in its own script by one of the AI providers above. In Safe mode, only Microsoft, Cloudflare and Groq are used. We don&apos;t keep the sound. If no service can read it, the voice of your device or browser does.</li>
        <li><b>Hosting:</b> Supabase holds the database and sign-in, Render runs our server, and Vercel serves the website. They process technical data such as your IP address. We use your country, taken from your IP address by Vercel, to skip models that aren&apos;t offered there and to fit web searches to where you are.</li>
      </ul>
      <p>These companies may process data outside your country.</p>
      <p>So that an answer isn&apos;t lost when your connection drops, our server holds it in its memory until two minutes after it is finished. It isn&apos;t written down there.</p>

      <h2>Who at TAIZU can see your chats</h2>
      <p>Other users can&apos;t. The database only gives each person their own chats.</p>
      <p>Your messages, answers, chat titles, folder names and memories are encrypted in your browser before they are saved. The keys are kept by a different service from the database, so the database alone can&apos;t be read. Your name, email address, dates, and which model answered are not encrypted this way.</p>
      <p>To be honest with you: this is not end-to-end encryption. The AI provider has to read your message to answer it, and it passes through our server, which doesn&apos;t write it to its logs. The person who runs TAIZU controls both the database and the keys, so could technically decrypt saved chats. We have no tool for that, and would only do it to fix a serious problem or if the law requires it.</p>

      <h2>Trying TAIZU without an account</h2>
      <p>You can send a message before signing in. It goes to an AI provider like any other, and we don&apos;t save it unless you sign in afterwards, when it becomes a chat in your account. To prevent abuse, our server counts messages per internet address for the day. The address is scrambled, kept only in memory, and never written down.</p>

      <h2>Shared links</h2>
      <p>If you create a share link, anyone who has it can read that chat, including messages you add later, until you press Stop sharing. The link itself contains the key to that one chat, so share it with care. If someone continued your chat, their copy stays in their account.</p>

      <h2>How long we keep things, and your choices</h2>
      <ul>
        <li>Chats and memories stay until you delete them or your account.</li>
        <li><b>Temporary chats</b> are not saved to your account and don&apos;t use memory. They still go to an AI provider to be answered.</li>
        <li><b>Download my data</b> and <b>Delete my account</b> are in Settings. Deleting your account removes your profile, chats, folders, memories and share links from our database right away. Backups kept by our database host, if any, expire on their own schedule.</li>
        <li>We can&apos;t delete what an AI provider has already kept under its own policy.</li>
      </ul>
      <p>Depending on where you live, you may have more rights over your data, such as asking for a correction or complaining to a data protection authority.</p>

      <h2>Age</h2>
      <p>TAIZU is for people aged 18 and over. We don&apos;t knowingly keep data from anyone younger.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date above. If the change is important, we will tell you in the app.</p>

      <h2>Contact</h2>
      <Contact />
    </InfoPage>
  );
}
