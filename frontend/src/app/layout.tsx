import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeScript from "@/components/ThemeScript";

export const metadata: Metadata = {
  title: "آفاق‌اپ | پلتفرم خدمات اداری",
  description:
    "اتصال مشتریان به اپراتورهای متخصص خدمات اداری با پرداخت امن و چت مستقیم",
  icons: { icon: "/afagh-logo.png" },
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
        {children}
      </body>
    </html>
  );
}
