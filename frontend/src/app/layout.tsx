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
    { media: "(prefers-color-scheme: dark)", color: "#15202b" },
    { media: "(prefers-color-scheme: light)", color: "#f1f5f9" },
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
    // dark به صورت پیش‌فرض فعال است؛ ThemeScript اگر تم ذخیره‌شده light باشد آن را حذف می‌کند
    <html lang="fa" dir="rtl" className="dark" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        <ThemeScript />
        {children}
      </body>
    </html>
  );
}
