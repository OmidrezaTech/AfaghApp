import type { Metadata } from "next";
import "./landing-story.css";
import HomeExperience from "@/components/marketing/HomeExperience";
import HomeSections, { HomeNotices } from "@/components/marketing/HomeSections";
import HeroArtwork, { heroImage } from "@/components/marketing/HeroArtwork";
import LandingMotion from "@/components/marketing/LandingMotion";
import JsonLd from "@/components/marketing/JsonLd";
import { siteUrl } from "@/lib/siteUrl";
import { SiteFooter, SiteNav } from "@/components/marketing/chrome";
import {
  getAnnouncements,
  getPosts,
  getServices,
  getSite,
  getStats,
} from "@/lib/publicApi";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  const title = `خدمات اداری آنلاین و پیگیری درخواست | ${site.siteName}`;
  const image = {
    url: `${siteUrl}${heroImage.path}`,
    width: heroImage.width,
    height: heroImage.height,
    alt: heroImage.alt,
    type: "image/jpeg",
  };
  return {
    title,
    description: site.description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description: site.description,
      type: "website",
      locale: "fa_IR",
      siteName: site.siteName,
      url: `${siteUrl}/`,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: site.description,
      images: [image],
    },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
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
  const [site, stats, services, posts, notices] = await Promise.all([
    getSite(),
    getStats(),
    getServices(),
    getPosts(3),
    getAnnouncements(),
  ]);

  // داده ساختاریافته: فقط اطلاعاتی که واقعاً داریم
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#org`,
        name: site.siteName,
        url: `${siteUrl}/`,
        description: site.description,
        logo: `${siteUrl}/afagh-logo.png`,
        ...(site.phone ? { telephone: site.phone } : {}),
        ...(site.email ? { email: site.email } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#site`,
        name: site.siteName,
        url: `${siteUrl}/`,
        inLanguage: "fa-IR",
        publisher: { "@id": `${siteUrl}/#org` },
      },
      {
        "@type": "WebPage",
        "@id": `${siteUrl}/#webpage`,
        url: `${siteUrl}/`,
        name: `خدمات اداری آنلاین ${site.siteName}`,
        description: site.description,
        inLanguage: "fa-IR",
        isPartOf: { "@id": `${siteUrl}/#site` },
        mainEntity: { "@id": `${siteUrl}/#administrative-services` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          contentUrl: `${siteUrl}${heroImage.path}`,
          caption: heroImage.alt,
          width: heroImage.width,
          height: heroImage.height,
        },
      },
      {
        "@type": "Service",
        "@id": `${siteUrl}/#administrative-services`,
        url: `${siteUrl}/services`,
        name: site.siteName,
        serviceType: "خدمات اداری آنلاین",
        provider: { "@id": `${siteUrl}/#org` },
        areaServed: "IR",
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "نرخنامه خدمات",
          itemListElement: services.flatMap((s) =>
            s.items.map((i) => ({
              "@type": "Offer",
              name: i.name,
              price: i.price * 10,
              priceCurrency: "IRR",
              url: `${siteUrl}/services/${s.slug}#service-${i.id}`,
              itemOffered: { "@type": "Service", name: i.name },
            })),
          ),
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${siteUrl}/#faq`,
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
    <div className="landing-page flex min-h-screen flex-col">
      <JsonLd value={jsonLd} />

      <SiteNav siteName={site.siteName} />

      <HomeExperience services={services} artwork={<HeroArtwork siteName={site.siteName} />} announcements={<HomeNotices notices={notices} />}>
        <HomeSections stats={statCards} faq={FAQ} posts={posts} site={site} />
      </HomeExperience>
      <LandingMotion />

      <SiteFooter site={site} />
    </div>
  );
}
