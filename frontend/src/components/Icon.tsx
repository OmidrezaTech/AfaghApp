"use client";

/** آیکون‌های فلت SVG - جایگزین ایموجی */
const PATHS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5",
  chat: "M21 12a8 8 0 0 1-8 8H4l2.4-2.9A8 8 0 1 1 21 12Z",
  clock: "M12 7v5l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  wallet: "M3 7.5A2.5 2.5 0 0 1 5.5 5H18a1 1 0 0 1 1 1v2M3 7.5V17a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 1 3 9v-1.5ZM16 14h.01",
  headset: "M4 13a8 8 0 1 1 16 0M4 13v4a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2Zm16 0v4a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2Z",
  dashboard: "M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6V11h-6v9Zm0-16v4h6V4h-6Z",
  users: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m16 0v-1a4 4 0 0 0-2-3.5M14 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm5 12v-1c0-.9-.3-1.7-.8-2.4M15.5 4.2a3 3 0 0 1 0 5.6",
  badge: "M12 3 4 6v5c0 4.5 3.2 8.6 8 10 4.8-1.4 8-5.5 8-10V6l-8-3Z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5.5-1.5L21 21",
  menu: "M4 7h16M4 12h16M4 17h16",
  // آیکون‌های جهت‌دارِ راست‌چین: «جلو» به سمت چپ، «عقب» به سمت راست
  forward: "m15 6-6 6 6 6",
  back: "m9 6 6 6-6 6",
  box: "M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16V8Zm0 0L12 12.5M20.5 8 12 12.5m0 0V20.5",
  card: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 4h18M6.5 15H10",
  tag: "M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Zm5.5-5h.01",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-5l-.4 2.6c-.7.3-1.4.7-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1c.6.5 1.3.9 2 1.2l.4 2.6h5l.4-2.6c.7-.3 1.4-.7 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  plus: "M12 5v14M5 12h14",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-15v2m0 16v2M4.2 4.2l1.4 1.4m12.8 12.8 1.4 1.4M2 12h2m16 0h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5m-5 5h9",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
  archive: "M4 7h16M5 7l1 13h12l1-13M9 7V4h6v3m-4 5v4",
  check: "m5 13 4 4L19 7",
  x: "M6 6l12 12M18 6 6 18",
  pencil: "m14 5 5 5L8 21H3v-5L14 5Zm2-2 3 3",
  trash: "M4 7h16M9 7V4h6v3m-7 3 1 10h6l1-10",
  bell: "M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Zm4 9a2 2 0 0 0 4 0",
  send: "m4 12 16-8-5 16-3-6-8-2Z",
  clip: "M20 11 12.5 18.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-7.5 7.5a2 2 0 0 1-3-3L15 6",
  star: "m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8L12 3Z",
  online: "M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 2v3m0 14v3M2 12h3m14 0h3m-2.9-7.1-2.1 2.1m-9.9 9.9-2.1 2.1m0-16.2 2.1 2.1m9.9 9.9 2.1 2.1",
  offline: "M3 3l18 18M8.5 16.4A7 7 0 0 1 12 15.5c1.3 0 2.5.3 3.5 1M5 12.5a10 10 0 0 1 4-2.4m7.5 1.4c.9.5 1.7 1.2 2.5 2M12 19.5h.01",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  right: "m9 6 6 6-6 6",
  left: "m15 6-6 6 6 6",
  lock: "M6 10V8a6 6 0 1 1 12 0v2m-13 0h14v10H5V10Z",
  doc: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5",
  bolt: "M13 2 4 14h6l-1 8 9-12h-6l1-8Z",
  support: "M4 13a8 8 0 0 1 16 0m-16 0v3a2 2 0 0 0 2 2h1v-6H6m14 1v3a2 2 0 0 1-2 2h-1v-6h1M4 13H2v3a2 2 0 0 0 2 2m18-5h2v3a2 2 0 0 1-2 2",
  building: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10M3 21h18M8 7h3M8 11h3M8 15h3",
  briefcase: "M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm5 0V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2",
  user2: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0",
  wallet2: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Zm0 0V6a1 1 0 0 1 1-1h11M17 13h.01",
  gavel: "M14 3 21 10M17.5 6.5 10 14M9.5 7.5l7 7M3 21h9M5.5 18.5l3-3 3 3-3 3-3-3Z",
  gauge: "M12 21a9 9 0 1 1 9-9M12 12l4-4",
};

export type IconName = keyof typeof PATHS;

export default function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: IconName | string;
  size?: number;
  className?: string;
}) {
  const d = PATHS[name] ?? PATHS.chat;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
