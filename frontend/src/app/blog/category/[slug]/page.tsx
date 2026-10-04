import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import { getCategories, getPostsByCategory, getSite } from "@/lib/publicApi";
import { faDate } from "@/lib/types";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

/** یافتن دسته از روی slug */
async function findCategory(slug: string) {
  const cats = await getCategories();
  return cats.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const [cat, site] = await Promise.all([findCategory(params.slug), getSite()]);
  if (!cat) return { title: `دسته یافت نشد | ${site.siteName}` };
  const desc =
    cat.description ||
    `مقالات دسته «${cat.name}» در وبلاگ ${site.siteName}؛ ${cat.count.toLocaleString("fa-IR")} مطلب آموزشی.`;
  return {
    title: `مقالات ${cat.name} | وبلاگ ${site.siteName}`,
    description: desc,
    keywords: [cat.name, "خدمات اداری", site.siteName],
    alternates: { canonical: `/blog/category/${cat.slug}` },
    openGraph: {
      title: `مقالات ${cat.name}`,
      description: desc,
      type: "website",
      locale: "fa_IR",
    },
  };
}

export default async function BlogCategoryPage({
  params,
}: {
  params: { slug: string };
}) {
  const cat = await findCategory(params.slug);
  if (!cat) notFound();

  const [posts, cats] = await Promise.all([
    getPostsByCategory(cat.name),
    getCategories(),
  ]);

  // مسیر راهنما برای گوگل
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "خانه", item: "/" },
      { "@type": "ListItem", position: 2, name: "وبلاگ", item: "/blog" },
      {
        "@type": "ListItem",
        position: 3,
        name: cat.name,
        item: `/blog/category/${cat.slug}`,
      },
    ],
  };

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <div className="space-y-8">
        {/* سربرگ دسته */}
        <header className="space-y-3">
          <nav className="flex items-center gap-1.5 text-[11px] text-muted">
            <Link href="/" className="hover:text-accent">
              خانه
            </Link>
            <Icon name="forward" size={11} />
            <Link href="/blog" className="hover:text-accent">
              وبلاگ
            </Link>
            <Icon name="forward" size={11} />
            <span className="text-ink">{cat.name}</span>
          </nav>
          <h1 className="text-3xl font-semibold">دسته «{cat.name}»</h1>
          <p className="max-w-2xl text-sm leading-8 text-muted">
            {cat.description || `مقالات آموزشی دسته ${cat.name}.`}
          </p>
          <span className="badge w-fit bg-accent/10 text-accent">
            {cat.count.toLocaleString("fa-IR")} مطلب
          </span>
        </header>

        {/* دسته‌های دیگر */}
        {cats.length > 1 && (
          <nav
            aria-label="دسته‌بندی دیگر"
            className="flex flex-wrap gap-2 border-y border-line py-3"
          >
            <Link href="/blog" className="chip">
              همه مطالب
            </Link>
            {cats
              .filter((c) => c.slug !== cat.slug)
              .map((c) => (
                <Link
                  key={c.slug}
                  href={`/blog/category/${c.slug}`}
                  className="chip"
                >
                  {c.name}
                  <span className="opacity-60">
                    {c.count.toLocaleString("fa-IR")}
                  </span>
                </Link>
              ))}
          </nav>
        )}

        {/* مطالب */}
        {posts.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            در این دسته هنوز مطلبی منتشر نشده است.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <article
                key={p.id}
                className="card group flex h-full flex-col gap-3 p-5"
              >
                <Link
                  href={`/blog/category/${p.categorySlug}`}
                  className="badge w-fit bg-accent/10 text-accent transition-colors hover:bg-accent/20"
                >
                  {p.category}
                </Link>
                <h2 className="text-sm font-bold leading-7">
                  <Link
                    href={`/blog/${p.slug}`}
                    className="transition-colors hover:text-accent"
                  >
                    {p.title}
                  </Link>
                </h2>
                <p className="line-clamp-3 text-xs leading-6 text-muted">
                  {p.excerpt}
                </p>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
                  <span>{p.authorName}</span>
                  <span>{faDate(p.publishedAt)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
