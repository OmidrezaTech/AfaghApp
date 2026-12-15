import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/components/marketing/AfChrome";
import {
  defaultHeroImage,
  renderLandingBlock,
} from "@/components/marketing/AfBlocks";
import JsonLd from "@/components/marketing/JsonLd";
import { landingDefault } from "@/lib/landingContent";
import {
  getAnnouncements,
  getLanding,
  getPosts,
  getServices,
  getSite,
} from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [site, data] = await Promise.all([getSite(), getLanding()]);
  const hero = (data ?? landingDefault).content.find(
    (block) => block.type === "Hero",
  )?.props;
  const seo = data?.root.props;
  const title =
    seo?.seoTitle?.trim() ||
    `${hero?.title || "کافی نت آنلاین آفاق"} | خدمات اداری و اینترنتی`;
  const description = (
    seo?.seoDescription?.trim() ||
    hero?.text ||
    site.description
  ).slice(0, 170);
  const images = [
    {
      url: hero?.image || defaultHeroImage,
      alt: hero?.imageAlt || "پیشخوان آنلاین آفاق",
    },
  ];
  return {
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      siteName: site.siteName,
      url: "/",
      locale: "fa_IR",
      type: "website",
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
  };
}

export default async function Home() {
  const [site, categories, posts, notices, saved] = await Promise.all([
    getSite(),
    getServices(),
    getPosts(3),
    getAnnouncements(),
    getLanding(),
  ]);
  const data = saved ?? landingDefault;
  const visibleFaq = data.content
    .find((block) => block.type === "Faq")
    ?.props.questions?.slice(0, 6);
  const graph: object[] = [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: site.siteName,
      url: `${siteUrl}/`,
      logo: `${siteUrl}/landing/logo.webp`,
      ...(site.phone ? { telephone: site.phone } : {}),
      ...(site.email ? { email: site.email } : {}),
    },
    {
      "@type": "WebSite",
      name: "کافی نت آنلاین آفاق",
      url: `${siteUrl}/`,
      inLanguage: "fa-IR",
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ];
  if (visibleFaq?.length)
    graph.push({
      "@type": "FAQPage",
      mainEntity: visibleFaq.map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    });
  return (
    <div className="af-public">
      <a className="af-skip" href="#main-content">
        رفتن به محتوای اصلی
      </a>
      <SiteNav siteName={site.siteName} categories={categories} />
      <main id="main-content">
        {data.content.map((block) => (
          <div key={block.props.id}>
            {renderLandingBlock(block.type, block.props, {
              site,
              categories,
              posts,
              notices,
            })}
          </div>
        ))}
      </main>
      <SiteFooter site={site} />
      <JsonLd value={{ "@context": "https://schema.org", "@graph": graph }} />
    </div>
  );
}
