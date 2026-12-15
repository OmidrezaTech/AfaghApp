import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BlogLayout, { BlogCards } from "@/components/marketing/BlogLayout";
import PublicShell from "@/components/PublicShell";
import JsonLd from "@/components/marketing/JsonLd";
import Icon from "@/components/Icon";
import { getCategories, getPostsByCategory, getSite } from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [categories, site] = await Promise.all([getCategories(), getSite()]);
  const category = categories.find((entry) => entry.slug === slug);
  if (!category) return { title: `دسته یافت نشد | ${site.siteName}` };

  const description = category.description || `مطالب آموزشی دستهٔ ${category.name} در وبلاگ ${site.siteName}.`;
  const url = `/blog/category/${category.slug}`;
  const title = `مقالات ${category.name} | وبلاگ ${site.siteName}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, type: "website", locale: "fa_IR", url },
  };
}

export default async function BlogCategoryPage({ params }: Props) {
  const { slug } = await params;
  const categories = await getCategories();
  const category = categories.find((entry) => entry.slug === slug);
  if (!category) notFound();
  const posts = await getPostsByCategory(category.name);

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "خانه", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "وبلاگ", item: `${siteUrl}/blog` },
      { "@type": "ListItem", position: 3, name: category.name, item: `${siteUrl}/blog/category/${category.slug}` },
    ],
  };

  return (
    <PublicShell>
      <JsonLd value={breadcrumb} />
      <div className="space-y-6">
        <header className="space-y-3">
          <nav aria-label="مسیر صفحه" className="flex items-center gap-1.5 text-xs text-muted">
            <Link href="/" className="hover:text-accent">خانه</Link>
            <Icon name="forward" size={12} />
            <Link href="/blog" className="hover:text-accent">وبلاگ</Link>
          </nav>
          <h1 className="text-3xl font-semibold">{category.name}</h1>
          {category.description && <p className="text-sm leading-7 text-muted">{category.description}</p>}
        </header>
        <BlogLayout categories={categories} activeCategory={category.slug}>
          {posts.length > 0 ? <BlogCards posts={posts} /> : <p className="card p-6 text-sm text-muted">هنوز مطلبی در این دسته منتشر نشده است.</p>}
        </BlogLayout>
      </div>
    </PublicShell>
  );
}
