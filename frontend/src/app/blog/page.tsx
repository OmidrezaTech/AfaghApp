import type { Metadata } from "next";
import Link from "next/link";
import BlogLayout, { BlogCards } from "@/components/marketing/BlogLayout";
import PublicShell from "@/components/PublicShell";
import Icon from "@/components/Icon";
import { getCategories, getPosts, getSite } from "@/lib/publicApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    title: `وبلاگ ${site.siteName} | راهنمای خدمات اداری`,
    description: `راهنمای ثبت سفارش، فاکتور، پیگیری خدمات و کار با ${site.siteName}.`,
    alternates: { canonical: "/blog" },
    openGraph: { title: `وبلاگ ${site.siteName}`, type: "website", locale: "fa_IR", url: "/blog" },
  };
}

export default async function BlogListPage() {
  const [posts, categories, site] = await Promise.all([getPosts(), getCategories(), getSite()]);
  const [featured, ...rest] = posts;

  return (
    <PublicShell>
      <div className="space-y-6">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-semibold sm:text-4xl">وبلاگ {site.siteName}</h1>
          <p className="text-sm leading-8 text-muted">راهنمای ثبت سفارش، بررسی فاکتور، پیگیری خدمات و استفاده از امکانات آفاق‌اپ.</p>
        </header>
        <BlogLayout categories={categories}>
          {featured ? (
            <>
              <article className="card space-y-3 border-accent/30 bg-accent/5 p-5 sm:p-7">
                <span className="flex items-center gap-2 text-xs font-semibold text-accent"><Icon name="doc" size={17} /> تازه‌ترین مطلب</span>
                <h2 className="text-xl font-bold leading-9 sm:text-2xl"><Link href={`/blog/${featured.slug}`} className="hover:text-accent">{featured.title}</Link></h2>
                {featured.excerpt && <p className="text-sm leading-7 text-muted">{featured.excerpt}</p>}
                <Link href={`/blog/${featured.slug}`} className="text-link">مطالعهٔ مطلب <Icon name="arrow" size={16} /></Link>
              </article>
              <BlogCards posts={rest} />
            </>
          ) : (
            <p className="card p-6 text-sm text-muted">هنوز مقاله‌ای منتشر نشده است.</p>
          )}
        </BlogLayout>
      </div>
    </PublicShell>
  );
}
