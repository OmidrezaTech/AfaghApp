import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeScript from "@/components/ThemeScript";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";
import FirstRunGate from "@/components/FirstRunGate";

export const metadata: Metadata = {
  title: "آفاق‌اپ | پلتفرم خدمات اداری",
  description:
    "اتصال مشتریان به اپراتورهای متخصص خدمات اداری با پرداخت امن و چت مستقیم",
  icons: {
    icon: [
      { url: "/afagh-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/afagh-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/afagh-icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "آفاق‌اپ",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0f1218" },
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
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
        <ServiceWorkerRegistration />
        <FirstRunGate />
        {children}
      </body>
    </html>
  );
}
