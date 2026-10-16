import type { Metadata } from "next";
import Link from "next/link";
import {
  FinalCta,
  FaqList,
  FeatureCard,
  Hero,
  HowItWorks,
  Section,
} from "@/components/marketing/sections";
import {
  AnnouncementBar,
  SiteFooter,
  SiteNav,
} from "@/components/marketing/chrome";
import Icon from "@/components/Icon";
import {
  getAnnouncements,
  getCategories,
  getServices,
  getSite,
  getStats,
} from "@/lib/publicApi";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `${site.siteName} | ${site.tagline}`,
    description: site.description,
    keywords: [
      "خدمات اداری آنلاین",
      "ثبت شرکت آنلاین",
      "استعلام خلافی",
      "اظهارنامه مالیاتی",
      "انجام خدمات بدون مراجعه حضوری",
    ],
    alternates: { canonical: "/" },
    openGraph: {
      title: `${site.siteName} | ${site.tagline}`,
      description: site.description,
      type: "website",
      locale: "fa_IR",
      siteName: site.siteName,
    },
    twitter: {
      card: "summary_large_image",
      title: site.siteName,
      description: site.description,
    },
    robots: { index: true, follow: true },
  };
}

const FEATURES = [
  {
    icon: "chat",
    t: "گفتگوی اختصاصی هر سفارش",
    d: "برای هماهنگی با اپراتور، پیام‌ها و فایل‌های مرتبط را در صفحه همان سفارش ببینید.",
  },
  {
    icon: "lock",
    t: "فاکتور پیش از شروع کار",
    d: "فاکتور را در سفارش بررسی کنید و پس از پرداخت، پیگیری انجام کار را ادامه دهید.",
  },
  {
    icon: "bell",
    t: "به‌روزرسانی وضعیت سفارش",
    d: "از پنل کاربری ببینید سفارش در چه مرحله‌ای است و چه اقدامی لازم دارید.",
  },
  {
    icon: "wallet2",
    t: "کیف پول و تسویه شفاف",
    d: "موجودی، تراکنش‌ها و درآمد اپراتور به تومان و با ریز کامل در پنل خودتان.",
  },
  {
    icon: "support",
    t: "پیگیری مشکل سفارش",
    d: "اگر در روند انجام کار مسئله‌ای پیش آمد، از بخش پشتیبانی درخواست بررسی ثبت کنید.",
  },
  {
    icon: "users",
    t: "اپراتور آزاد و موسسه",
    d: "می‌توانید مستقل سفارش بگیرید یا در یک موسسه با مدیریت و تقویم حضور کار کنید.",
  },
];

const STEPS = [
  {
    title: "ثبت سفارش",
    body: "خدمت را انتخاب کنید، توضیحات و مدارک را بنویسید و سفارش را ثبت کنید.",
  },
  {
    title: "بررسی و اعلام هزینه",
    body: "اپراتور درخواست را بررسی می‌کند و در صورت پذیرش، فاکتور سفارش را می‌فرستد.",
  },
  {
    title: "پرداخت فاکتور",
    body: "جزئیات فاکتور را ببینید و از مسیر پرداخت درج‌شده در سفارش اقدام کنید.",
  },
  {
    title: "دریافت نتیجه",
    body: "فایل‌ها و توضیحات تحویل را در صفحه سفارش بررسی کنید و در صورت نیاز با اپراتور گفتگو کنید.",
  },
];

const FAQ = [
  {
    q: "آفاق‌اپ چیست؟",
    a: "آفاق‌اپ بستری برای ثبت و پیگیری آنلاین خدمات اداری است. درخواست‌تان را ثبت می‌کنید، فاکتور و پیام‌های مرتبط را در صفحه سفارش می‌بینید و با اپراتور هماهنگ می‌شوید.",
  },
  {
    q: "چطور ثبت‌نام می‌کنم؟",
    a: "شماره همراه‌تان را وارد کنید و کد تایید را ثبت کنید. برای ثبت سفارش مشتری، مدرک اضافه‌ای لازم نیست.",
  },
  {
    q: "چطور هزینه سفارش را پرداخت کنم؟",
    a: "اپراتور پس از بررسی درخواست، فاکتور را در صفحه سفارش ثبت می‌کند. مبلغ و روش پرداخت را پیش از پرداخت همان‌جا بررسی کنید.",
  },
  {
    q: "چطور سفارشم را پیگیری کنم؟",
    a: "از بخش سفارش‌های من، صفحه همان سفارش را باز کنید تا وضعیت، فاکتور، پیام‌ها و فایل‌های ثبت‌شده را ببینید.",
  },
  {
    q: "اگر از نتیجه راضی نبودم چه کنم؟",
    a: "در صفحه سفارش گزینه ثبت شکایت را انتخاب کنید و موضوع را توضیح دهید. وضعیت درخواست را از بخش پشتیبانی پیگیری کنید.",
  },
  {
    q: "قیمت‌ها چطور مشخص می‌شوند؟",
    a: "نرخنامه هر خدمت قیمت پایه را نشان می‌دهد. مبلغ نهایی در فاکتور سفارش مشخص می‌شود؛ پیش از پرداخت جزئیات را بررسی کنید.",
  },
  {
    q: "اطلاعات من امن است؟",
    a: "اطلاعات حساب و فایل‌های هر سفارش را فقط در پنل خودتان و صفحه مربوط به همان سفارش ببینید. اطلاعات ورودتان را با دیگران به اشتراک نگذارید.",
  },
  {
    q: "چطور با پشتیبانی ارتباط بگیرم؟",
    a: "از بخش پشتیبانی در پنل کاربری، یا در همان گفتگوی سفارش پیام بگذارید تا در جریان کار پاسخ داده شود.",
  },
];

export default async function Home() {
  const [site, stats, services, announcements, blogCats] = await Promise.all([
    getSite(),
    getStats(),
    getServices(),
    getAnnouncements(),
    getCategories(),
  ]);
  const allItems = services.flatMap((s) => s.items);

  // داده ساختاریافته: فقط اطلاعاتی که واقعاً داریم
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "#org",
        name: site.siteName,
        url: "/",
        description: site.description,
        logo: "/afagh-logo.png",
        ...(site.phone ? { telephone: site.phone } : {}),
        ...(site.email ? { email: site.email } : {}),
      },
      {
        "@type": "WebSite",
        "@id": "#site",
        name: site.siteName,
        url: "/",
        inLanguage: "fa-IR",
        publisher: { "@id": "#org" },
      },
      {
        "@type": "Service",
        name: site.siteName,
        serviceType: "خدمات اداری آنلاین",
        provider: { "@id": "#org" },
        areaServed: "IR",
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "نرخنامه خدمات",
          itemListElement: services.flatMap((s) =>
            s.items.map((i) => ({
              "@type": "Offer",
              name: i.name,
              price: i.price,
              priceCurrency: "IRT",
              itemOffered: { "@type": "Service", name: i.name },
            })),
          ),
        },
      },
      {
        "@type": "FAQPage",
        "@id": "#faq",
        mainEntity: FAQ.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  // آمار واقعی: اگر داده‌ای وجود ندارد، اصلاً نمایش داده نمی‌شود
  const statCards = [
    stats.orders > 0 && {
      v: stats.orders.toLocaleString("fa-IR"),
      l: "سفارش ثبت‌شده",
    },
    stats.ordersDone > 0 && {
      v: stats.ordersDone.toLocaleString("fa-IR"),
      l: "سفارش تحویل‌شده",
    },
    stats.services > 0 && {
      v: stats.services.toLocaleString("fa-IR"),
      l: "دسته خدمت فعال",
    },
    stats.avgRating !== null && {
      v: `${stats.avgRating.toLocaleString("fa-IR")} از ۵`,
      l: `میانگین ${stats.ratingCount.toLocaleString("fa-IR")} نظر`,
    },
    stats.institutes > 0 && {
      v: stats.institutes.toLocaleString("fa-IR"),
      l: "موسسه فعال",
    },
  ].filter(Boolean) as { v: string; l: string }[];

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <SiteNav
        siteName={site.siteName}
        services={services.map((s) => ({
          name: s.name,
          slug: s.slug,
          count: s.items.length,
        }))}
        blogs={blogCats.map((b) => ({
          name: b.name,
          slug: b.slug,
          count: b.count,
        }))}
      />
      <AnnouncementBar items={announcements} />

      <main className="flex-1">
        {/* ۱ — هیرو */}
        <Hero
          badge="خدمات اداری، از یک جا"
          title={
            <>
              درخواست‌تان را آنلاین ثبت کنید
              <br />
              و <span className="text-accent">مرحله‌به‌مرحله</span> پیگیری کنید
            </>
          }
          subtitle="خدمت موردنیاز را انتخاب کنید، فاکتور را ببینید و با اپراتور در صفحه سفارش در ارتباط باشید؛ مراحل انجام کار در پنل شما ثبت می‌شود."
          primaryCta={{ href: "/login", label: "ثبت درخواست" }}
          secondaryCta={{ href: "/services", label: "مشاهده خدمات" }}
          stats={
            statCards.length > 0 && (
              <div className="flex flex-wrap gap-x-8 gap-y-5 pt-5">
                {statCards.map((s) => (
                  <div key={s.l}>
                    <div className="text-xl font-semibold">{s.v}</div>
                    <div className="mt-0.5 text-xs text-muted">{s.l}</div>
                  </div>
                ))}
              </div>
            )
          }
        />

        {/* مسیر سفارش */}
        <Section
          id="workflow"
          eyebrow="شروع ساده"
          title="از ثبت درخواست تا دریافت نتیجه"
          lead="چهار مرحله روشن، تا بدانید سفارش‌تان در چه وضعیتی است و قدم بعدی چیست."
          className="border-t border-line"
        >
          <HowItWorks steps={STEPS} />
        </Section>

        {/* ۴ — امکانات */}
        <Section
          id="features"
          eyebrow="امکانات آفاق‌اپ"
          title="پیگیری سفارش در یک صفحه"
          lead="پیام‌ها، فاکتور و فایل‌های مربوط به هر درخواست کنار هم قرار می‌گیرند."
          className="border-t border-line"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <FeatureCard key={f.t} icon={f.icon} title={f.t} body={f.d} />
            ))}
          </div>
        </Section>

        {/* خدمات */}
        {services.length > 0 && (
          <Section
            id="services"
            eyebrow="انتخاب خدمت"
            title="خدمت موردنظرتان را پیدا کنید"
            lead="دسته‌بندی را باز کنید تا جزئیات و قیمت پایه خدمات را ببینید. مبلغ نهایی در فاکتور سفارش مشخص می‌شود."
            className="border-t border-line"
          >
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <Link
                  key={s.id}
                  href={`/services/${s.slug}`}
                  className="marketing-card marketing-card-interactive group block overflow-hidden transition-colors"
                >
                  <div className="flex items-center gap-3 border-b border-line bg-panel2/60 px-5 py-4">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                      <Icon name="badge" size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15px] font-bold">{s.name}</h3>
                      <p className="mt-0.5 text-[11px] text-muted">{s.items.length.toLocaleString("fa-IR")} خدمت</p>
                    </div>
                    <Icon name="forward" size={17} className="shrink-0 text-muted transition-transform group-hover:-translate-x-1" />
                  </div>
                  <ul className="space-y-0 px-5 py-2">
                    {s.items.slice(0, 4).map((i) => (
                      <li
                        key={i.id}
                        className="flex items-center justify-between gap-3 border-b border-line/70 py-3 text-[13px] last:border-0"
                      >
                        <span className="min-w-0 truncate text-muted">{i.name}</span>
                        <span className="shrink-0 font-bold text-ink">
                          {money(i.price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between px-5 pb-4 text-xs font-bold text-accent">
                    <span>دیدن همه خدمات این دسته</span>
                    <span className="rounded-full bg-accent/10 p-2"><Icon name="forward" size={14} /></span>
                  </div>
                </Link>
              ))}
            </div>
          </Section>
        )}

        {/* نرخنامه */}
        {services.length > 0 && allItems.length > 0 && (
          <Section
            eyebrow="تعرفه"
            title="پیش از سفارش، نرخنامه را ببینید"
            lead={`قیمت پایه خدمات از ${money(Math.min(...allItems.map((i) => i.price)))} تا ${money(Math.max(...allItems.map((i) => i.price)))} است. مبلغ نهایی در فاکتور همان سفارش مشخص می‌شود.`}
            className="border-t border-line"
          >
            <div className="mx-auto max-w-2xl text-center">
              <Link
                href="/services/price"
                className="btn-primary !px-6 !py-3 !text-sm"
              >
                مشاهده تعرفه‌ها
              </Link>
            </div>
          </Section>
        )}

        {/* ۱۱ — FAQ */}
        <Section
          id="faq"
          eyebrow="سوالات متداول"
          title="هر چه باید بدانید"
          className="border-t border-line"
        >
          <FaqList items={FAQ} />
        </Section>

        {/* ۱۲ — CTA نهایی */}
        <FinalCta
          title="خدمت موردنیازتان را پیدا کنید"
          body="حساب کاربری بسازید، نرخ پایه را ببینید و درخواست‌تان را ثبت کنید. فاکتور و مراحل انجام کار از پنل قابل پیگیری است."
          cta={{ href: "/services", label: "دیدن خدمات و قیمت‌ها" }}
        />
      </main>

      <SiteFooter site={site} />
    </div>
  );
}
