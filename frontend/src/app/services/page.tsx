import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import JsonLd from "@/components/marketing/JsonLd";
import ServiceDirectory from "@/components/marketing/ServiceDirectory";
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

export default async function ServicesPage({ searchParams }: { searchParams: { q?: string | string[] } }) {
  const services = await getServices();
  const initialQuery = typeof searchParams.q === "string" ? searchParams.q : "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "خدمات و تعرفه‌ها",
    itemListElement: services.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: s.name,
      url: `${siteUrl}/services/${s.slug}`,
    })),
  };

  return (
    <PublicShell>
      <JsonLd value={jsonLd} />
      <ServiceDirectory key={initialQuery} services={services} initialQuery={initialQuery} />
    </PublicShell>
  );
}
