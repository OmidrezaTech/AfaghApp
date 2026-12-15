import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./experience.css";
import "./landing-home.css";
import "./messenger.css";
import "./dock.css";
import "./motion.css";
import "./account.css";
import "./workspace.css";
import MotionExperience from "@/components/MotionExperience";
import ThemeScript from "@/components/ThemeScript";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";
import FirstRunGate from "@/components/FirstRunGate";
import { siteUrl } from "@/lib/siteUrl";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "آفاق‌اپ | پلتفرم خدمات اداری",
  description:
    "ثبت درخواست خدمات اداری، دریافت فاکتور و پیگیری سفارش در یک پنل کاربری",
  other: {
    enamad: "52745224",
  },
  icons: {
    icon: { url: "/afagh-favicon.svg", sizes: "any", type: "image/svg+xml" },
    apple: [
      { url: "/afagh-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "آفاق‌اپ",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#282828" },
    { media: "(prefers-color-scheme: light)", color: "#f6f8f7" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        <ThemeScript />
        <MotionExperience />
        <ServiceWorkerRegistration />
        <FirstRunGate />
        {children}
      </body>
    </html>
  );
}
