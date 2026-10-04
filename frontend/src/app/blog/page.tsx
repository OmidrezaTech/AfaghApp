import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import { getCategories, getPosts, getSite } from "@/lib/publicApi";
import { faDate } from "@/lib/types";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `وبلاگ ${site.siteName} | راهنمای خدمات اداری`,
    description: `مقالات آموزشی درباره خدمات اداری، پرداخت امن، ثبت سفارش و ساخت موسسه در ${site.siteName}.`,
    alternates: { canonical: "/blog" },
    openGraph: {
      title: `وبلاگ ${site.siteName}`,
      type: "website",
      locale: "fa_IR",
    },
  };
}

export default async function BlogListPage() {
  const [posts, cats, site] = await Promise.all([
    getPosts(),
    getCategories(),
    getSite(),
  ]);
  const [featured, ...rest] = posts;

  return (
    <PublicShell>
      <div className="space-y-8">
        {/* سربرگ */}
        <header className="max-w-3xl space-y-3">
          <h1 className="text-3xl font-semibold sm:text-4xl">
            وبلاگ {site.siteName}
          </h1>
          <p className="text-sm leading-8 text-muted">
            راهنماهای کاربردی درباره انجام خدمات اداری، پرداخت امن، داوری شکایات
            و کار با پلتفرم.
          </p>
        </header>

        {/* ناوبری دسته‌بندی — مثل وردپرس */}
        {cats.length > 0 && (
          <nav
            aria-label="دسته‌بندی مطالب"
            className="flex flex-wrap gap-2 border-y border-line py-4"
          >
            <span className="flex items-center gap-1.5 pl-2 text-[11px] font-bold text-muted">
              <Icon name="tag" size={14} />
              دسته‌بندی:
            </span>
            <Link href="/blog" className="chip chip-active">
              همه مطالب
              <span className="opacity-60">
                {posts.length.toLocaleString("fa-IR")}
              </span>
            </Link>
            {cats.map((c) => (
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

        {posts.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            هنوز مقاله‌ای منتشر نشده است.
          </p>
        ) : (
          <>
            {/* مقاله شاخص */}
            {featured && (
              <Link
                href={`/blog/${featured.slug}`}
                className="card group grid gap-6 p-6 transition-colors hover:border-accent/50 sm:p-8 lg:grid-cols-[1.15fr_1fr] lg:items-center"
              >
                <div className="space-y-4">
                  <span className="badge w-fit bg-accent/10 text-accent">
                    جدیدترین مطلب
                  </span>
                  <h2 className="text-xl font-semibold leading-9 sm:text-2xl">
                    {featured.title}
                  </h2>
                  <p className="text-sm leading-8 text-muted">
                    {featured.excerpt}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted">
                    <span className="rounded-md bg-line/60 px-2 py-0.5 font-bold text-ink">
                      {featured.category}
                    </span>
                    <span>{featured.authorName}</span>
                    <span>{faDate(featured.publishedAt)}</span>
                    <span className="flex items-center gap-1 text-accent">
                      ادامه مطلب
                      <Icon
                        name="forward"
                        size={13}
                        className="transition-transform group-hover:-translate-x-1"
                      />
                    </span>
                  </div>
                </div>
                <div className="flex h-full min-h-[170px] items-center justify-center rounded-xl border border-dashed border-line bg-panel2 p-8">
                  <span className="text-4xl">📄</span>
                </div>
              </Link>
            )}

            {/* شبکه بقیه مطالب — دسته‌بندی جدا کارت است تا لینک تودرتو نداشته باشیم */}
            {rest.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rest.map((p) => (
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
                    <h3 className="text-sm font-bold leading-7">
                      <Link
                        href={`/blog/${p.slug}`}
                        className="transition-colors hover:text-accent"
                      >
                        {p.title}
                      </Link>
                    </h3>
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
          </>
        )}
      </div>
    </PublicShell>
  );
}
