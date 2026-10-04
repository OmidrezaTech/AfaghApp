import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getServices, getSite } from "@/lib/publicApi";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `خدمات اداری آنلاین و نرخنامه | ${site.siteName}`,
    description: `فهرست خدمات اداری ${site.siteName} با نرخنامه شفاف؛ مالیاتی، خودرو و ثبت شرکت — آنلاین، با پرداخت امن و پیگیری لحظه‌ای.`,
    alternates: { canonical: "/services" },
    openGraph: {
      title: `خدمات اداری آنلاین | ${site.siteName}`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

export default async function ServicesPage() {
  const services = await getServices();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "خدمات اداری",
    itemListElement: services.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: s.name,
      url: `/services/${s.slug}`,
    })),
  };

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="space-y-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold">خدمات و نرخنامه</h1>
          <p className="max-w-2xl text-sm leading-8 text-muted">
            هر خدمت صفحه و نرخنامه مخصوص خودش را دارد. قیمت‌ها پایه هستند و
            فاکتور نهایی بر اساس حجم کار صادر می‌شود.
          </p>
        </header>

        {services.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            هنوز خدمتی ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-5">
            {services.map((s) => (
              <Link
                key={s.id}
                href={`/services/${s.slug}`}
                className="card block p-6 transition-colors hover:border-accent/50"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <Icon name="badge" size={20} className="text-accent" />
                    {s.name}
                  </h2>
                  <Icon name="forward" size={18} className="text-muted" />
                </div>
                {s.description && (
                  <p className="mb-4 text-xs leading-7 text-muted">
                    {s.description}
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="data-table min-w-[420px]">
                    <thead className="text-xs text-muted">
                      <tr className="border-b border-line">
                        <th className="p-2 text-right font-medium">خدمت</th>
                        <th className="p-2 text-right font-medium">توضیح</th>
                        <th className="p-2 text-left font-medium">قیمت پایه</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.items.map((i) => (
                        <tr
                          key={i.id}
                          className="border-b border-line/50 last:border-0"
                        >
                          <td className="p-2 font-bold">{i.name}</td>
                          <td className="p-2 text-xs text-muted">
                            {i.description || "—"}
                          </td>
                          <td className="whitespace-nowrap p-2 text-left font-semibold">
                            {money(i.price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
