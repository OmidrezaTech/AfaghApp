import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import ServiceDirectory from "@/components/marketing/ServiceDirectory";
import { getServices, getSite } from "@/lib/publicApi";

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
      <ServiceDirectory services={services} />
    </PublicShell>
  );
}
