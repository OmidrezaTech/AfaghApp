import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import JsonLd from "@/components/marketing/JsonLd";
import AfCatalog from "@/components/marketing/AfCatalog";
import AfBreadcrumb, { homeCrumb, servicesCrumb } from "@/components/marketing/AfBreadcrumb";
import { categoryHref } from "@/lib/landingCatalog";
import { getServices, getSite } from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  const title = `خدمات اداری آنلاین و تعرفه‌ها | ${site.siteName}`;
  const description = `خدمات اداری ${site.siteName} را جست‌وجو کنید، قیمت پایهٔ هر خدمت را ببینید و درخواست‌تان را آنلاین ثبت کنید.`;
  return {
    title,
    description,
    alternates: { canonical: "/services" },
    openGraph: {
      title,
      description,
      url: `${siteUrl}/services`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [services, { q }] = await Promise.all([getServices(), searchParams]);
  const initialQuery = typeof q === "string" ? q : "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "خدمات و تعرفه‌ها",
    itemListElement: services.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: s.name,
      url: `${siteUrl}${categoryHref(s)}`,
    })),
  };

  return (
    <PublicShell>
      <JsonLd value={jsonLd} />
      <AfBreadcrumb items={[homeCrumb, servicesCrumb]} />
      <AfCatalog key={initialQuery} categories={services} title="دسته‌بندی خدمات" text="خدمت موردنیاز را با جستجو یا فیلتر دسته پیدا کنید و تعرفه و جزئیات آن را ببینید." initialQuery={initialQuery} catalogue />
    </PublicShell>
  );
}
