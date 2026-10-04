import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import { FinalCta, HowItWorks } from "@/components/marketing/sections";
import Icon from "@/components/Icon";
import { getService, getSite } from "@/lib/publicApi";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const [service, site] = await Promise.all([
    getService(params.slug),
    getSite(),
  ]);
  if (!service) return { title: `خدمت یافت نشد | ${site.siteName}` };
  const desc =
    service.description ||
    `انجام آنلاین ${service.name} در ${site.siteName} با پرداخت امن، پیگیری لحظه‌ای و فاکتور رسمی.`;
  return {
    title: `${service.name} | انجام آنلاین و نرخنامه | ${site.siteName}`,
    description: desc.slice(0, 300),
    keywords: [
      service.name,
      `${service.name} آنلاین`,
      "خدمات اداری",
      site.siteName,
    ],
    alternates: { canonical: `/services/${service.slug}` },
    openGraph: {
      title: `${service.name} | ${site.siteName}`,
      description: desc.slice(0, 300),
      type: "website",
      locale: "fa_IR",
    },
  };
}

export default async function ServicePage({
  params,
}: {
  params: { slug: string };
}) {
  const [service, site] = await Promise.all([
    getService(params.slug),
    getSite(),
  ]);
  if (!service) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: service.name,
        description: service.description || `انجام آنلاین ${service.name}`,
        url: `/services/${service.slug}`,
        provider: { "@type": "Organization", name: site.siteName },
        areaServed: "IR",
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: `نرخنامه ${service.name}`,
          itemListElement: service.items.map((i) => ({
            "@type": "Offer",
            name: i.name,
            description: i.description || undefined,
            price: i.price,
            priceCurrency: "IRT",
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: "/" },
          {
            "@type": "ListItem",
            position: 2,
            name: "خدمات",
            item: "/services",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: service.name,
            item: `/services/${service.slug}`,
          },
        ],
      },
    ],
  };

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* نان راه */}
      <nav
        aria-label="مسیر"
        className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted"
      >
        <Link href="/" className="hover:text-ink">
          خانه
        </Link>
        <Icon name="forward" size={12} />
        <Link href="/services" className="hover:text-ink">
          خدمات
        </Link>
        <Icon name="forward" size={12} />
        <span className="font-bold text-ink">{service.name}</span>
      </nav>

      <article className="space-y-12">
        <header className="space-y-4">
          <span className="badge bg-accent/10 text-accent">خدمات اداری</span>
          <h1 className="text-3xl font-semibold sm:text-4xl">{service.name}</h1>
          <p className="max-w-2xl text-sm leading-8 text-muted">
            {service.description ||
              `انجام ${service.name} به‌صورت آنلاین در ${site.siteName}؛ بدون مراجعه حضوری، با پرداخت امن در صندوق اختصاصی و پیگیری لحظه‌ای وضعیت سفارش.`}
          </p>
          {/* آمار واقعی این دسته — فقط اگر صفر نباشد */}
          {(service.ordersDone ?? 0) > 0 && (
            <p className="text-xs text-muted">
              تا امروز{" "}
              <b className="text-ink">
                {(service.ordersDone ?? 0).toLocaleString("fa-IR")}
              </b>{" "}
              سفارش این دسته با موفقیت تحویل شده است.
            </p>
          )}
          <Link
            href="/login"
            className="btn-primary mt-2 inline-flex !px-5 !py-2.5"
          >
            ثبت سفارش {service.name}
          </Link>
        </header>

        {/* نرخنامه */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">نرخنامه {service.name}</h2>
          {service.items.length === 0 ? (
            <p className="text-sm text-muted">
              برای این دسته هنوز خدمتی ثبت نشده است.
            </p>
          ) : (
            <div className="card overflow-x-auto p-0">
              <table className="data-table min-w-[480px]">
                <thead className="bg-panel2 text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="p-3 text-right font-medium">خدمت</th>
                    <th className="p-3 text-right font-medium">توضیح</th>
                    <th className="p-3 text-left font-medium">قیمت پایه</th>
                  </tr>
                </thead>
                <tbody>
                  {service.items.map((i) => (
                    <tr
                      key={i.id}
                      className="border-b border-line/50 last:border-0"
                    >
                      <td className="p-3 font-bold">{i.name}</td>
                      <td className="p-3 text-xs leading-6 text-muted">
                        {i.description || "—"}
                      </td>
                      <td className="whitespace-nowrap p-3 text-left font-semibold">
                        {money(i.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-muted">
            قیمت‌ها پایه هستند و مبلغ نهایی بر اساس حجم و جزئیات کار در فاکتور
            رسمی سفارش اعلام می‌شود.
          </p>
        </section>

        {/* مراحل انجام این خدمت */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">
            چطور {service.name} را سفارش می‌دهید؟
          </h2>
          <HowItWorks
            steps={[
              {
                title: "ثبت درخواست",
                body: `در پنل کاربری، دسته ${service.name} را انتخاب و توضیحات کار خود را بنویسید.`,
              },
              {
                title: "انتخاب اپراتور",
                body: "اپراتور متخصص سفارش را می‌پذیرد و در گفتگوی اختصاصی با شما هماهنگ می‌کند.",
              },
              {
                title: "پرداخت امن",
                body: "فاکتور صادر می‌شود و پرداخت شما در صندوق اختصاصی نگه داشته می‌شود.",
              },
              {
                title: "دریافت نتیجه",
                body: "خروجی کار تحویل داده می‌شود و با تأیید شما مبلغ آزاد می‌شود.",
              },
            ]}
          />
        </section>

        {/* چرا این پلتفرم برای این خدمت */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">
            چرا از {site.siteName} استفاده کنید؟
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                t: "بدون مراجعه حضوری",
                d: `برای ${service.name} دیگر لازم نیست حضوری مراجعه کنید.`,
              },
              {
                t: "پیگیری لحظه‌ای",
                d: "هر مرحله از کار در گفتگوی سفارش به شما اعلام می‌شود.",
              },
              {
                t: "پرداخت امن",
                d: "پول شما تا تأیید نهایی در صندوق نگه داشته می‌شود.",
              },
            ].map((x) => (
              <div key={x.t} className="card space-y-2 p-5">
                <h3 className="text-sm font-bold">{x.t}</h3>
                <p className="text-xs leading-7 text-muted">{x.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* خدمات مرتبط */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">خدمات دیگر</h2>
          <div className="flex flex-wrap gap-2">
            <Link href="/services" className="btn-ghost !py-2 text-xs">
              همه خدمات
            </Link>
            <Link href="/blog" className="btn-ghost !py-2 text-xs">
              راهنمای {service.name} در وبلاگ
            </Link>
          </div>
        </section>
      </article>

      <FinalCta
        title={`${service.name} را آنلاین انجام دهید`}
        body="همین حالا ثبت‌نام کنید، سفارش را ثبت کنید و کار را با خیال راحت به متخصص بسپارید."
      />
    </PublicShell>
  );
}
