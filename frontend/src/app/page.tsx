import type { Metadata } from "next";
import HomeExperience from "@/components/marketing/HomeExperience";
import HomeSections from "@/components/marketing/HomeSections";
import {
  AnnouncementBar,
  SiteFooter,
  SiteNav,
} from "@/components/marketing/chrome";
import {
  getAnnouncements,
  getCategories,
  getServices,
  getSite,
  getStats,
} from "@/lib/publicApi";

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

      <HomeExperience services={services}>
        <HomeSections stats={statCards} faq={FAQ} />
      </HomeExperience>

      <SiteFooter site={site} />
    </div>
  );
}
