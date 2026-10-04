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

const PROBLEMS = [
  {
    icon: "home",
    t: "مراجعه حضوری و صف",
    d: "ساعت‌ها در راه و صف اداره برای کاری که با چند کلیک انجام می‌شد.",
  },
  {
    icon: "clock",
    t: "پیگیری تلفنی",
    d: "هر بار زنگ بزنید تا بفهمید کار در چه مرحله‌ای است.",
  },
  {
    icon: "doc",
    t: "پیچیدگی سامانه‌ها",
    d: "فرم‌های طولانی و ناآشنایی با مراحل قانونی هر کار.",
  },
  {
    icon: "x",
    t: "خطا در اطلاعات",
    d: "یک کد یا عدد اشتباه و کل پرونده باید از اول.",
  },
];

const SOLUTIONS = [
  {
    icon: "bolt",
    t: "سریع",
    d: "ثبت سفارش در چند دقیقه، بدون نیاز به مراجعه.",
  },
  {
    icon: "check",
    t: "ساده",
    d: "فرم کوتاه و راهنمای قدم‌به‌قدم برای هر خدمت.",
  },
  {
    icon: "lock",
    t: "قابل اعتماد",
    d: "اپراتور متخصص با امتیاز واقعی و سابقه قابل بررسی.",
  },
  {
    icon: "online",
    t: "در دسترس همیشه",
    d: "شب و روز، بدون محدودیت ساعت اداری.",
  },
];

const FEATURES = [
  {
    icon: "chat",
    t: "گفتگوی اختصاصی هر سفارش",
    d: "پیام‌ها، فایل‌ها و فاکتور در همان گفتگو می‌ماند و هیچ‌چیز پس از پایان پاک نمی‌شود؛ یعنی همیشه سند دارید.",
  },
  {
    icon: "lock",
    t: "پرداخت امن در صندوق",
    d: "پول شما تا وقتی خروجی کار را تأیید نکنید نزد پلتفرم می‌ماند و بعد به اپراتور منتقل می‌شود.",
  },
  {
    icon: "bell",
    t: "اعلان لحظه‌ای",
    d: "هر تغییر وضعیت — از پذیرش تا تحویل و حتی رأی داوری — همان لحظه به شما اطلاع داده می‌شود.",
  },
  {
    icon: "wallet2",
    t: "کیف پول و تسویه شفاف",
    d: "موجودی، تراکنش‌ها و درآمد اپراتور به تومان و با ریز کامل در پنل خودتان.",
  },
  {
    icon: "support",
    t: "پشتیبانی و داوری",
    d: "اگر اختلافی پیش بیاید، پرونده را پشتیبانی بررسی و رأی منصفانه صادر می‌کند.",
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
    title: "پذیرش و فاکتور",
    body: "اپراتور سفارش را می‌پذیرد و فاکتور صادر می‌کند.",
  },
  {
    title: "پرداخت امن",
    body: "پرداخت شما در صندوق اختصاصی نگه داشته می‌شود.",
  },
  {
    title: "تحویل و تأیید",
    body: "خروجی کار را تأیید کنید تا مبلغ به اپراتور برسد.",
  },
];

const WHO = [
  {
    icon: "user2",
    t: "افراد و کسب‌وکارهای کوچک",
    d: "برای انجام سریع کارهای روزمره اداری بدون درگیر شدن با پیچیدگی سامانه‌های دولتی.",
  },
  {
    icon: "briefcase",
    t: "کسب‌وکارهای در حال رشد",
    d: "برای ثبت شرکت، امور مالیاتی و کارهای ثبتی که هر بار باید پیگیری شود.",
  },
  {
    icon: "building",
    t: "موسسات و شرکت‌ها",
    d: "برای ساخت تیم اپراتوری، تقسیم کار و مدیریت یکپارچه تقویم و پروژه‌ها.",
  },
];

const FAQ = [
  {
    q: "آفاق‌اپ چیست؟",
    a: "آفاق‌اپ یک پلتفرم خدمات اداری است که مشتری را به اپراتورهای متخصص وصل می‌کند. سفارش ثبت می‌کنید، در گفتگوی اختصاصی پیگیری می‌کنید و پرداخت‌تان تا تأیید نهایی در صندوق امانی می‌ماند.",
  },
  {
    q: "چطور ثبت‌نام می‌کنم؟",
    a: "کافی است با شماره موبایل وارد شوید؛ کد تایید پیامک می‌شود و بدون نیاز به مدارک اضافه وارد پنل می‌شوید.",
  },
  {
    q: "پرداختم امن است؟",
    a: "بله. پس از پرداخت، مبلغ در صندوق اختصاصی همان سفارش نگه داشته می‌شود، نه در حساب اپراتور. فقط وقتی خروجی کار را تأیید کنید، مبلغ به اپراتور منتقل می‌شود.",
  },
  {
    q: "چطور سفارشم را پیگیری کنم؟",
    a: "هر سفارش یک گفتگوی اختصاصی دارد. وضعیت سفارش، فاکتور، فایل‌ها و پیام‌ها همان‌جا و بدون حذف باقی می‌مانند.",
  },
  {
    q: "اگر از نتیجه راضی نبودم چه کنم؟",
    a: "در صفحه سفارش گزینه ثبت شکایت را بزنید. پرونده به پشتیبانی می‌رود، طرف مقابل می‌تواند دفاعیه بنویسد و پشتیبانی رأی منصفانه صادر می‌کند.",
  },
  {
    q: "قیمت‌ها چطور مشخص می‌شوند؟",
    a: "هر خدمت قیمت پایه در نرخنامه دارد و فاکتور نهایی توسط اپراتور بر اساس حجم کار صادر می‌شود.",
  },
  {
    q: "اطلاعات من امن است؟",
    a: "پیام‌ها و فایل‌های شما غیرقابل حذف نگه داشته می‌شوند تا در صورت اختلاف سند داشته باشید. اسناد حساس فقط در گفتگوی همان سفارش در دسترس طرفین آن سفارش است.",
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
          badge="خدمات اداری، آنلاین و مطمئن"
          title={
            <>
              کارهای اداری‌تان را
              <br />
              <span className="text-accent">آنلاین و مطمئن</span> انجام دهید
            </>
          }
          subtitle={site.description}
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

        {/* ۲ — مشکل مشتری */}
        <Section
          eyebrow="مسئله"
          title="هنوز برای کارهای ساده باید وقت زیادی صرف می‌کنید؟"
          lead="این‌ها همان چیزهایی است که بیشتر کاربران ما هنگام مراجعه حضوری تجربه کرده‌اند."
          className="border-t border-line"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PROBLEMS.map((p) => (
              <FeatureCard key={p.t} icon={p.icon} title={p.t} body={p.d} />
            ))}
          </div>
          <p className="mt-10 text-center text-[15px] font-bold text-accent">
            ما این فرایند را ساده کرده‌ایم.
          </p>
        </Section>

        {/* ۳ — راه‌حل */}
        <Section
          eyebrow="راه‌حل"
          title="یک راه ساده برای انجام کارهای شما"
          lead="بدون پیچیدگی، بدون مراجعه، بدون پیگیری تلفنی."
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SOLUTIONS.map((s) => (
              <div key={s.t} className="card space-y-3 p-7 text-center">
                <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-ink text-lg font-semibold text-bg">
                  {s.t[0]}
                </span>
                <h3 className="text-[15px] font-bold">{s.t}</h3>
                <p className="text-[13px] leading-7 text-muted">{s.d}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ۴ — امکانات */}
        <Section
          id="features"
          eyebrow="امکانات"
          title="همه‌چیز در یک پنل"
          lead="هر آنچه برای یک سفارش لازم دارید، در یک جا."
          className="border-t border-line"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <FeatureCard key={f.t} icon={f.icon} title={f.t} body={f.d} />
            ))}
          </div>
        </Section>

        {/* ۵ — چطور کار می‌کند */}
        <Section eyebrow="فرآیند" title="فقط در چهار مرحله">
          <HowItWorks steps={STEPS} />
        </Section>

        {/* ۶ — خدمات (لینک به صفحات SEO هر خدمت) */}
        {services.length > 0 && (
          <Section
            id="services"
            eyebrow="خدمات"
            title="خدمات موجود در پلتفرم"
            lead="هر دسته صفحه و نرخنامه مخصوص خودش را دارد."
            className="border-t border-line"
          >
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <Link
                  key={s.id}
                  href={`/services/${s.slug}`}
                  className="card group space-y-4 p-6 transition-colors hover:border-accent/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold">{s.name}</h3>
                    <Icon
                      name="forward"
                      size={16}
                      className="shrink-0 text-muted transition-transform group-hover:-translate-x-1"
                    />
                  </div>
                  <ul className="space-y-2">
                    {s.items.map((i) => (
                      <li
                        key={i.id}
                        className="flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="text-muted">{i.name}</span>
                        <span className="shrink-0 font-bold">
                          {money(i.price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Link>
              ))}
            </div>
          </Section>
        )}

        {/* ۷ — چرا ما */}
        <Section
          eyebrow="مزیت"
          title="چرا کاربران ما را انتخاب می‌کنند؟"
          lead="مواردی که واقعاً در پلتفرم وجود دارد، نه شعار."
        >
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                t: "شفافیت کامل",
                d: "قیمت پایه در نرخنامه، فاکتور رسمی و ریز تراکنش‌ها در کیف پول.",
              },
              {
                t: "پیگیری لحظه‌ای",
                d: "هر تغییر وضعیت سفارش همان لحظه اعلان می‌شود.",
              },
              {
                t: "داوری منصفانه",
                d: "پرونده شکایت با رأی شفاف مالک به نتیجه می‌رسد.",
              },
            ].map((x) => (
              <div key={x.t} className="card space-y-3 p-7">
                <h3 className="text-[15px] font-bold">{x.t}</h3>
                <p className="text-[13px] leading-8 text-muted">{x.d}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ۸ — اعتمادسازی (فقط اعداد واقعی) */}
        <Section
          eyebrow="اعتماد"
          title="کاربران و فعالیت واقعی"
          lead="این اعداد مستقیم از پایگاه داده پلتفرم خوانده می‌شوند."
          className="border-t border-line"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              stats.orders > 0 && { v: stats.orders, l: "سفارش ثبت‌شده" },
              stats.ordersDone > 0 && {
                v: stats.ordersDone,
                l: "سفارش تحویل‌شده",
              },
              stats.operators > 0 && { v: stats.operators, l: "اپراتور فعال" },
              stats.avgRating !== null && {
                v: `${stats.avgRating} از ۵`,
                l: `رضایت از ${stats.ratingCount} نظر`,
              },
            ]
              .filter(Boolean)
              .map((x, i) => {
                const c = x as { v: number | string; l: string };
                return (
                  <div key={i} className="card space-y-2 p-8 text-center">
                    <div className="text-3xl font-semibold">
                      {typeof c.v === "number"
                        ? c.v.toLocaleString("fa-IR")
                        : c.v}
                    </div>
                    <div className="text-[13px] text-muted">{c.l}</div>
                  </div>
                );
              })}
          </div>
        </Section>

        {/* ۹ — مناسب چه کسانی است */}
        <Section eyebrow="مخاطب" title="این پلتفرم برای چه کسانی ساخته شده؟">
          <div className="grid gap-5 sm:grid-cols-3">
            {WHO.map((w) => (
              <div key={w.t} className="card space-y-3 p-7">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Icon name={w.icon} size={20} />
                </span>
                <h3 className="text-[15px] font-bold">{w.t}</h3>
                <p className="text-[13px] leading-8 text-muted">{w.d}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ۱۰ — قیمت (خلاصه + لینک به نرخنامه کامل) */}
        {services.length > 0 && allItems.length > 0 && (
          <Section
            eyebrow="تعرفه"
            title="قیمت‌ها شفاف و بدون ابهام"
            lead={`از ${money(Math.min(...allItems.map((i) => i.price)))} تا ${money(Math.max(...allItems.map((i) => i.price)))} · ثبت‌نام رایگان است و فقط بعد از انجام خدمت پرداخت می‌کنید.`}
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
          title="آماده‌اید ساده‌تر شروع کنید؟"
          body="همین حالا رایگان ثبت‌نام کنید، اولین سفارش را ثبت کنید و تجربه انجام خدمات اداری بدون مراجعه حضوری را از همین امروز شروع کنید."
        />
      </main>

      <SiteFooter site={site} />
    </div>
  );
}
