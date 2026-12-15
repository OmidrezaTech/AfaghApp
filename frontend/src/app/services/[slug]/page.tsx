import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import AfBreadcrumb, {
  homeCrumb,
  servicesCrumb,
} from "@/components/marketing/AfBreadcrumb";
import { CatalogSidebar, ServiceCard } from "@/components/marketing/AfCatalog";
import JsonLd from "@/components/marketing/JsonLd";
import {
  artFor,
  catalogEntries,
  categoryHref,
  numberFa,
} from "@/lib/landingCatalog";
import { getService, getServices } from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getService(encodeURIComponent(slug));
  if (!category) return { title: "دسته خدمات یافت نشد" };
  const title = `${category.name} | خدمات و تعرفه | آفاق`;
  const description = (
    category.description ||
    `لیست ریزخدمات ${category.name}، تعرفه‌های پایه و جزئیات ثبت سفارش آنلاین در آفاق.`
  ).slice(0, 165);
  return {
    title,
    description,
    alternates: { canonical: categoryHref(category) },
    openGraph: { title, description, images: [artFor(category)] },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const [category, categories] = await Promise.all([
    getService(encodeURIComponent(slug)),
    getServices(),
  ]);
  if (!category) notFound();
  const entries = catalogEntries([category]);
  return (
    <PublicShell>
      <AfBreadcrumb
        items={[
          homeCrumb,
          servicesCrumb,
          { label: category.name, href: categoryHref(category) },
        ]}
      />
      <div className="af-category-header">
        <div>
          <span className="af-kicker">خدمات و تعرفه‌ها</span>
          <h1>{category.name}</h1>
          <p>
            {category.description ||
              "ریزخدمات این دسته را ببینید و برای اطلاع از تعرفه و شروع درخواست، جزئیات خدمت را باز کنید."}
          </p>
        </div>
        <img
          src={artFor(category)}
          width={350}
          height={350}
          alt=""
          decoding="async"
        />
      </div>
      <div className="af-catalog-layout">
        <CatalogSidebar categories={categories} current={category.slug} />
        <section className="af-catalog-results">
          <h2>خدمات {category.name}</h2>
          <p className="af-result-count">{numberFa(entries.length)} خدمت</p>
          {entries.length ? (
            <div className="af-service-grid">
              {entries.map((item) => (
                <div id={`service-${item.id}`} key={item.id}>
                  <ServiceCard item={item} />
                </div>
              ))}
            </div>
          ) : (
            <p className="af-empty">خدمتی در این دسته ثبت نشده است.</p>
          )}
        </section>
      </div>
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: category.name,
          itemListElement: entries.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            url: `${siteUrl}${item.href}`,
          })),
        }}
      />
    </PublicShell>
  );
}
