import Link from "next/link";
import JsonLd from "@/components/marketing/JsonLd";
import { siteUrl } from "@/lib/siteUrl";

export const homeCrumb = { label: "خانه", href: "/" };
export const servicesCrumb = { label: "خدمات", href: "/services" };

export default function AfBreadcrumb({
  items,
}: {
  items: { label: string; href: string }[];
}) {
  return (
    <>
      <nav aria-label="مسیر صفحه" className="af-breadcrumb">
        <ol>
          {items.map(({ label, href }, index) => (
            <li key={href}>
              {index > 0 && <span aria-hidden="true">‹</span>}
              {index === items.length - 1 ? (
                <span aria-current="page">{label}</span>
              ) : (
                <Link href={href}>{label}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: items.map(({ label, href }, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: label,
            item: new URL(href, siteUrl).href,
          })),
        }}
      />
    </>
  );
}
