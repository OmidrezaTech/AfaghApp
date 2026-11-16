import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getServices, getSite, getStats } from "@/lib/publicApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `درباره ${site.siteName} | ${site.tagline}`,
    description: site.description,
    keywords: [
      "آفاق اپ",
      "خدمات اداری",
      "ثبت شرکت",
      "مالیات",
      "تعویض پلاک",
      "خدمات آنلاین",
    ],
    openGraph: {
      title: `درباره ${site.siteName}`,
      description: site.description,
      type: "website",
      locale: "fa_IR",
    },
    alternates: { canonical: "/about" },
  };
}

const FEATURES = [
  {
    icon: "card",
    title: "فاکتور پیش از شروع کار",
    body: "اپراتور پس از بررسی درخواست، مبلغ و جزئیات فاکتور را در صفحه سفارش ثبت می‌کند.",
  },
  {
    icon: "chat",
    title: "گفتگوی اختصاصی برای هر سفارش",
    body: "برای هماهنگی، پیام‌ها، فایل‌ها و فاکتور مربوط به هر سفارش را در همان صفحه ببینید.",
  },
  {
    icon: "gavel",
    title: "پیگیری درخواست پشتیبانی",
    body: "اگر درباره روند سفارش مشکلی داشتید، از بخش پشتیبانی درخواست بررسی ثبت کنید.",
  },
  {
    icon: "users",
    title: "اپراتور آزاد و موسسه",
    body: "می‌توانید مستقل سفارش بگیرید یا در یک موسسه با مدیریت، تقویم حضور و تسویه منظم کار کنید.",
  },
];

const STEPS = [
  {
    n: "۱",
    t: "ثبت سفارش",
    d: "نوع خدمت را انتخاب کنید و توضیحات و مدارک را بنویسید.",
    icon: "doc" as const,
  },
  {
    n: "۲",
    t: "پذیرش و فاکتور",
    d: "اپراتور درخواست را بررسی می‌کند و در صورت پذیرش، فاکتور را در سفارش ثبت می‌کند.",
    icon: "check" as const,
  },
  {
    n: "۳",
    t: "پرداخت فاکتور",
    d: "مبلغ و روش پرداخت را بررسی کنید و پیش از شروع کار، فاکتور را پرداخت کنید.",
    icon: "wallet" as const,
  },
  {
    n: "۴",
    t: "دریافت نتیجه",
    d: "اپراتور نتیجه را در صفحه سفارش به شما تحویل می‌دهد.",
    icon: "send" as const,
  },
];

export default async function AboutPage() {
  const [site, stats, services] = await Promise.all([
    getSite(),
    getStats(),
    getServices(),
  ]);

  const statCards = [
    { v: stats.ordersDone, l: "سفارش انجام‌شده" },
    { v: stats.operators, l: "اپراتور فعال" },
    { v: stats.institutes, l: "موسسه همکار" },
    { v: stats.serviceItems, l: "خدمت قابل سفارش" },
  ].filter((s) => s.v > 0);

  return (
    <PublicShell>
      <div className="space-y-16 sm:space-y-20 lg:space-y-24">
        {/* ================= هیرو: دو ستونی تا عرض دسکتاپ استفاده شود ================= */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div className="space-y-6">
            <span className="badge bg-accent/10 text-accent">
              درباره {site.siteName}
            </span>
            <h1 className="text-3xl font-semibold leading-relaxed tracking-tight sm:text-4xl lg:text-[2.75rem]">
              خدمات اداری را آنلاین ثبت کنید و مرحله‌به‌مرحله پیگیری کنید
            </h1>
            <p className="max-w-xl text-[16px] leading-9 text-muted sm:text-base">
              {site.description}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/login" className="btn-primary btn-lg">
                <Icon name="bolt" size={16} />
                شروع کنید
              </Link>
              <Link href="/services" className="btn-ghost btn-lg">
                مشاهده خدمات
              </Link>
            </div>
          </div>

          {/* کارت آمار — در دسکتاپ کنار متن می‌نشیند، در موبایل زیر آن */}
          <div className="card overflow-hidden p-0">
            <div className="border-b border-line bg-panel2 px-5 py-3.5 text-xs font-semibold">
              آمار واقعی پلتفرم
            </div>
            <dl className="grid grid-cols-2">
              {(statCards.length ? statCards : [{ v: 0, l: "در حال رشد" }]).map(
                (s, i) => (
                  <div
                    key={s.l}
                    className={`space-y-1 px-5 py-5 ${i % 2 === 0 ? "border-l border-line" : ""} ${
                      i < 2 ? "border-b border-line" : ""
                    }`}
                  >
                    <dd className="text-2xl font-semibold tracking-tight">
                      {s.v.toLocaleString("fa-IR")}
                    </dd>
                    <dt className="text-[13px] text-muted">{s.l}</dt>
                  </div>
                ),
              )}
            </dl>
          </div>
        </section>

        {/* ================= چه چیزی متفاوت است ================= */}
        <section className="space-y-6">
          <header className="space-y-2">
            <span className="eyebrow">مزیت‌ها</span>
            <h2 className="page-title">
              چه چیزی {site.siteName} را متفاوت می‌کند؟
            </h2>
          </header>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="card-link space-y-3 p-5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Icon name={f.icon} size={19} />
                </span>
                <h3 className="text-[16px] font-bold leading-7">{f.title}</h3>
                <p className="text-[15px] leading-7 text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ================= مسیر سفارش: خط زمانی افقی در دسکتاپ ================= */}
        <section className="space-y-6">
          <header className="space-y-2">
            <span className="eyebrow">مسیر کار</span>
            <h2 className="page-title">سفارش شما در چهار قدم انجام می‌شود</h2>
          </header>
          <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* خط اتصال فقط در دسکتاپ */}
            <span
              aria-hidden
              className="absolute inset-x-0 top-6 hidden h-px bg-line lg:block"
            />
            {STEPS.map((s) => (
              <li key={s.n} className="card relative space-y-3 p-5">
                <span className="relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-panel text-sm font-semibold text-accent">
                  {s.n}
                </span>
                <h3 className="flex items-center gap-2 text-[16px] font-bold">
                  <Icon name={s.icon} size={16} className="text-muted" />
                  {s.t}
                </h3>
                <p className="text-[15px] leading-7 text-muted">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ================= دسته‌بندی خدمات: کارت‌های قابل کلیک ================= */}
        {services.length > 0 && (
          <section className="space-y-6">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <span className="eyebrow">خدمات</span>
                <h2 className="page-title">در چه حوزه‌هایی کمک می‌کنیم؟</h2>
              </div>
              <Link href="/services" className="btn-ghost btn-sm">
                همه خدمات
                <Icon name="forward" size={13} />
              </Link>
            </header>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <Link
                  key={s.id}
                  href={`/services/${s.slug}`}
                  className="card-link group space-y-3 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-bold">{s.name}</h3>
                    <Icon
                      name="forward"
                      size={15}
                      className="text-muted transition-transform group-hover:-translate-x-1"
                    />
                  </div>
                  {s.description && (
                    <p className="line-clamp-2 text-[15px] leading-7 text-muted">
                      {s.description}
                    </p>
                  )}
                  <span className="badge w-fit bg-ink/[0.06] text-muted">
                    {s.items.length.toLocaleString("fa-IR")} خدمت
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* ================= راه‌های ارتباط: سه ستونی ================= */}
        <section className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="card flex flex-col justify-center gap-4 p-6">
            <h2 className="page-title">راه‌های ارتباط</h2>
            <p className="text-[15px] leading-7 text-muted">
              برای هر سؤالی درباره خدمات، پرداخت یا پیگیری سفارش از هر کدام از
              راه‌های زیر با ما در تماس باشید.
            </p>
            <Link href="/contact" className="btn-primary w-fit">
              ارسال پیام
              <Icon name="forward" size={14} />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: "headset" as const,
                label: "پشتیبانی",
                value: site.phone,
                href: `tel:${site.phone}`,
              },
              {
                icon: "chat" as const,
                label: "ایمیل",
                value: site.email,
                href: `mailto:${site.email}`,
              },
              { icon: "home" as const, label: "نشانی", value: site.address },
              {
                icon: "clip" as const,
                label: "وبلاگ",
                value: "راهنمای خدمات و پرداخت",
                href: "/blog",
              },
            ]
              .filter((c) => Boolean(c.value))
              .map((c) => {
                const inner = (
                  <>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent/10 text-accent">
                      <Icon name={c.icon} size={17} />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <span className="block text-[13px] text-muted">
                        {c.label}
                      </span>
                      <span
                        className="block truncate text-[15px] font-bold"
                        dir={c.icon === "home" ? "rtl" : "ltr"}
                      >
                        {c.value}
                      </span>
                    </div>
                  </>
                );
                return c.href ? (
                  <Link
                    key={c.label}
                    href={c.href}
                    className="card-link flex items-center gap-3 p-4"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div
                    key={c.label}
                    className="card flex items-center gap-3 p-4"
                  >
                    {inner}
                  </div>
                );
              })}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
