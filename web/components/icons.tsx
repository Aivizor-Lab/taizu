// Small line icons used across TAIZU.
const I = ({ d, children }: { d?: string; children?: React.ReactNode }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);

export const IconPlus = () => <I d="M12 5v14M5 12h14" />;
export const IconSearch = () => (
  <I>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </I>
);
export const IconChat = () => <I d="M4 5h16v11H8l-4 4z" />;
export const IconCode = () => <I d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14" />;
export const IconImage = () => (
  <I>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-9 9" />
  </I>
);
export const IconFolder = () => <I d="M3 7h6l2 2h10v10H3z" />;
export const IconSettings = () => (
  <I>
    <circle cx="12" cy="12" r="3" />
    <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" />
  </I>
);
export const IconAttach = () => <I d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3l7.5-7.5" />;
export const IconGlobe = () => (
  <I>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
  </I>
);
export const IconMic = () => (
  <I>
    <rect x="9" y="3" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </I>
);
export const IconSend = () => <I d="M12 19V5M5 12l7-7 7 7" />;
export const IconMenu = () => <I d="M4 7h16M4 12h16M4 17h16" />;
export const IconTrash = () => <I d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />;
export const IconShare = () => <I d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />;
export const IconShield = () => <I d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3ZM9 12l2 2 4-4" />;
export const IconBest = () => <I d="M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8L11 4ZM19 15.5v5M16.5 18h5" />;
export const IconFast = () => <I d="M13 3 5.5 13.5H11l-1 7.5 7.5-10.5H12l1-7.5Z" />;
export const IconLanguage = () => <I d="M3.5 6h9M8 4v2M11 6c-.7 3.8-3.4 6.8-7 8M5.6 8.8c1.2 2.4 3.1 4.2 5.6 5M11.5 20.5l4.2-10 4.3 10M13 17h5.6" />;
export const IconNext = () => <I d="M9.5 6l6 6-6 6" />;
export const IconBack = () => <I d="M14.5 6l-6 6 6 6" />;
export const IconClose = () => <I d="M6 6l12 12M18 6L6 18" />;
export const IconCheck = () => <I d="M5 12.5l4.5 4.5L19 7.5" />;
export const IconStop = () => <I d="M8 8h8v8H8z" />;
export const IconCopy = () => <I d="M9 9h10v10H9zM5 15V5h10" />;
export const IconRedo = () => <I d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />;
export const IconSpeaker = () => <I d="M4 10v4h4l5 4V6L8 10H4ZM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />;
export const IconGhost = () => <I d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20ZM10 11h.01M14 11h.01" />;
export const IconDownload = () => <I d="M12 4v11M7 10l5 5 5-5M5 20h14" />;
export const IconSidebar = () => <I d="M4 5h16v14H4zM9 5v14" />;
export const IconDoc = () => <I d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />;
export const IconSun = () => (
  <I>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
  </I>
);
export const IconMoon = () => <I d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />;
export const IconSystem = () => <I d="M4 5h16v11H4zM9 20h6M12 16v4" />;
