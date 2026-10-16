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
    description: `خدمات اداری ${site.siteName} را ببینید، قیمت پایه هر خدمت را بررسی کنید و درخواست‌تان را آنلاین ثبت کنید.`,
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
            قیمت پایه هر خدمت را ببینید. مبلغ نهایی پس از بررسی درخواست، در فاکتور سفارش اعلام می‌شود.
          </p>
        </header>

        {services.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            هنوز خدمتی برای ثبت سفارش آماده نیست.
          </p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {services.map((s) => (
              <Link
                key={s.id}
                href={`/services/${s.slug}`}
                className="marketing-card marketing-card-interactive group block overflow-hidden transition-colors"
              >
                <div className="flex items-center gap-3 border-b border-line bg-panel2/60 px-5 py-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Icon name="badge" size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold">{s.name}</h2>
                    <p className="mt-0.5 text-xs text-muted">{s.items.length.toLocaleString("fa-IR")} خدمت</p>
                  </div>
                  <Icon name="forward" size={18} className="text-muted transition-transform group-hover:-translate-x-1" />
                </div>
                {s.description && (
                  <p className="px-5 py-4 text-xs leading-7 text-muted">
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
