import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getSite } from "@/lib/publicApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `تماس با ما | ${site.siteName}`,
    description: `راه‌های ارتباط با ${site.siteName}: پشتیبانی تلفنی، پنل کاربری و راهنمای خدمات اداری آنلاین.`,
    alternates: { canonical: "/contact" },
    openGraph: {
      title: `تماس با ${site.siteName}`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

const CHANNELS = [
  {
    icon: "headset",
    t: "پشتیبانی داخل پنل",
    d: "از حساب کاربری، بخش پشتیبانی را باز کنید و پیام‌تان را برای تیم پشتیبانی بفرستید.",
  },
  {
    icon: "chat",
    t: "گفتگوی سفارش",
    d: "اگر پرسش‌تان درباره یک سفارش است، از صفحه همان سفارش پیام بگذارید تا جزئیات در دسترس باشد.",
  },
  {
    icon: "clock",
    t: "پاسخ‌گویی",
    d: "پیام‌های پشتیبانی در ساعات کاری بررسی و پاسخ داده می‌شوند.",
  },
];

export default async function ContactPage() {
  const site = await getSite();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: `تماس با ${site.siteName}`,
    ...(site.phone
      ? {
          mainEntity: {
            "@type": "Organization",
            name: site.siteName,
            telephone: site.phone,
          },
        }
      : {}),
  };

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="space-y-10">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold">تماس با ما</h1>
          <p className="max-w-2xl text-sm leading-8 text-muted">
            برای هر سؤالی درباره خدمات، سفارش یا همکاری، از یکی از راه‌های زیر
            استفاده کنید.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CHANNELS.map((c) => (
            <div key={c.t} className="card space-y-2.5 p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Icon name={c.icon} size={18} />
              </span>
              <h2 className="text-sm font-bold">{c.t}</h2>
              <p className="text-xs leading-7 text-muted">{c.d}</p>
            </div>
          ))}
        </div>

        <section className="card space-y-4 p-6">
          <h2 className="text-lg font-semibold">اطلاعات تماس</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <dt className="text-muted">پشتیبانی تلفنی</dt>
              <dd className="font-bold" dir="ltr">
                {site.phone || "—"}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <dt className="text-muted">ایمیل</dt>
              <dd className="font-bold" dir="ltr">
                {site.email || "—"}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">نشانی</dt>
              <dd className="font-bold">{site.address || "—"}</dd>
            </div>
          </dl>
          <p className="text-[11px] text-muted">
            اطلاعات تماس از پنل تنظیمات مدیریت می‌شود؛ در صورت خالی بودن، از پنل
            کاربری پیام بدهید.
          </p>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link href="/login" className="btn-primary !px-5 !py-2.5">
            ورود به پنل کاربری
          </Link>
          <Link href="/services" className="btn-ghost !px-5 !py-2.5">
            دیدن خدمات
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
