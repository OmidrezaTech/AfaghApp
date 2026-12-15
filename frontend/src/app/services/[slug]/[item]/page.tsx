import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import AfBreadcrumb, {
  homeCrumb,
  servicesCrumb,
} from "@/components/marketing/AfBreadcrumb";
import { Price, ServiceCard } from "@/components/marketing/AfCatalog";
import JsonLd from "@/components/marketing/JsonLd";
import { catalogEntries, categoryHref } from "@/lib/landingCatalog";
import { getService } from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

type ItemParams = { slug: string; item: string };
type Props = { params: Promise<ItemParams> };
export const dynamic = "force-dynamic";

async function loadItem({ slug, item }: ItemParams) {
  const itemId = /^(\d+)(?:-[a-z0-9-]+)?$/.exec(item)?.[1];
  if (!itemId) return null;
  const category = await getService(encodeURIComponent(slug));
  if (!category) return null;
  const entries = catalogEntries([category]);
  const selected = entries.find((entry) => String(entry.id) === itemId);
  return selected
    ? {
        category,
        selected,
        similar: entries
          .filter((entry) => entry.id !== selected.id)
          .slice(0, 3),
      }
    : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadItem(await params);
  if (!data) return { title: "خدمت یافت نشد", robots: { index: false } };
  const { selected } = data;
  const title = `${selected.name} آنلاین | تعرفه و ثبت سفارش آفاق`;
  const description = (
    selected.description ||
    `تعرفه پایه و راهنمای ثبت و پیگیری ${selected.name} را در پیشخوان آنلاین آفاق ببینید.`
  ).slice(0, 170);
  return {
    title,
    description,
    alternates: { canonical: selected.href },
    openGraph: { title, description, images: [selected.image] },
  };
}

export default async function ItemPage({ params }: Props) {
  const route = await params;
  const data = await loadItem(route);
  if (!data) notFound();
  const { category, selected, similar } = data;
  if (selected.href.split("/").at(-1) !== route.item)
    permanentRedirect(selected.href);
  const summary =
    selected.description ||
    `برای ${selected.name} درخواست خود را ثبت کنید. کارشناس مدارک، زمان تقریبی و هزینه را در همان سفارش مشخص می‌کند.`;
  return (
    <PublicShell>
      <AfBreadcrumb
        items={[
          homeCrumb,
          servicesCrumb,
          { label: category.name, href: categoryHref(category) },
          { label: selected.name, href: selected.href },
        ]}
      />
      <article className="af-detail-layout">
        <div>
          <header className="af-detail-header">
            <span className="af-kicker">{category.name}</span>
            <h1>{selected.name}</h1>
            <p>{summary}</p>
          </header>
          <section className="af-detail-copy">
            <h2>ثبت درخواست و مدارک</h2>
            <p>
              از دکمهٔ ثبت درخواست وارد پنل شوید. نام این خدمت در فرم انتخاب
              می‌شود. مدارک خوانا و جزئیات لازم را پس از هماهنگی در گفت‌وگوی
              همان سفارش بفرستید.
            </p>
            <h2>تعرفه و تحویل</h2>
            <p>
              شرح و مبلغ نهایی در فاکتور پرونده درج می‌شوند. پس از پرداخت، وضعیت
              انجام کار و نتیجه را از صفحه سفارش پیگیری کنید.
            </p>
            <Link className="af-text-link" href="/faq">
              راهنمای هزینه، پرداخت و پیگیری <Icon name="arrow" size={17} />
            </Link>
          </section>
        </div>
        <aside className="af-quote">
          <img src={selected.image} alt="" width={350} height={350} />
          <div>
            <span>تعرفه پایه</span>
            <p>
              <Price value={selected.price} />
            </p>
            <Link
              className="af-btn af-btn-primary"
              href={`/login?service=${selected.id}`}
            >
              ثبت درخواست <Icon name="arrow" size={17} />
            </Link>
          </div>
        </aside>
      </article>
      {similar.length > 0 && (
        <section className="af-section">
          <h2>خدمات مرتبط</h2>
          <div className="af-service-grid">
            {similar.map((item) => (
              <ServiceCard item={item} key={item.id} />
            ))}
          </div>
        </section>
      )}
      <JsonLd
        value={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: selected.name,
          description: summary,
          url: `${siteUrl}${selected.href}`,
          image: `${siteUrl}${selected.image}`,
          provider: { "@type": "Organization", name: "آفاق‌اپ" },
          ...(selected.price > 0
            ? {
                offers: {
                  "@type": "Offer",
                  price: selected.price * 10,
                  priceCurrency: "IRR",
                  url: `${siteUrl}${selected.href}`,
                },
              }
            : {}),
        }}
      />
    </PublicShell>
  );
}
