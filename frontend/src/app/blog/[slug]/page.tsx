import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import { getCategories, getPost, getPosts, getSite } from "@/lib/publicApi";
import { faDate } from "@/lib/types";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const [post, site] = await Promise.all([getPost(params.slug), getSite()]);
  if (!post) {
    return { title: `مقاله یافت نشد | ${site.siteName}` };
  }
  return {
    title: `${post.seoTitle || post.title} | ${site.siteName}`,
    description: post.seoDescription || post.excerpt,
    keywords: [post.category, "خدمات اداری", site.siteName],
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: post.seoTitle || post.title,
      description: post.seoDescription || post.excerpt,
      type: "article",
      locale: "fa_IR",
      publishedTime: post.publishedAt ?? undefined,
      authors: [post.authorName],
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: { slug: string };
}) {
  const post = await getPost(params.slug);
  if (!post) notFound();

  const [cats, allPosts] = await Promise.all([getCategories(), getPosts()]);
  const related = allPosts
    .filter((p) => p.category === post.category && p.slug !== post.slug)
    .slice(0, 3);
  const otherCats = cats
    .filter((c) => c.slug !== post.categorySlug)
    .slice(0, 6);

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
        name: post.category,
        item: `/blog/category/${post.categorySlug}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: post.title,
        item: `/blog/${post.slug}`,
      },
    ],
  };

  const article = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.seoDescription || post.excerpt,
    datePublished: post.publishedAt,
    author: { "@type": "Person", name: post.authorName },
    articleSection: post.category,
    inLanguage: "fa-IR",
  };

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />

      <div className="space-y-10">
        <article className="mx-auto max-w-2xl space-y-6">
          {/* مسیر راهنما */}
          <nav className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
            <Link href="/" className="hover:text-accent">
              خانه
            </Link>
            <Icon name="forward" size={11} />
            <Link href="/blog" className="hover:text-accent">
              وبلاگ
            </Link>
            <Icon name="forward" size={11} />
            <Link
              href={`/blog/category/${post.categorySlug}`}
              className="hover:text-accent"
            >
              {post.category}
            </Link>
          </nav>

          <header className="space-y-4">
            <Link
              href={`/blog/category/${post.categorySlug}`}
              className="badge w-fit bg-accent/10 text-accent hover:bg-accent/20"
            >
              {post.category}
            </Link>
            <h1 className="text-2xl font-semibold leading-10 sm:text-3xl">
              {post.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
              <span>نویسنده: {post.authorName}</span>
              <span className="text-line">|</span>
              <span>{faDate(post.publishedAt)}</span>
            </div>
            {post.excerpt && (
              <p className="rounded-lg border-r-2 border-accent bg-accent/5 p-4 text-[15px] leading-7 text-muted">
                {post.excerpt}
              </p>
            )}
          </header>

          <div className="prose-afagh space-y-4 text-[16px] leading-8">
            {(post.body ?? "")
              .split("\n")
              .filter((line) => line.trim() !== "")
              .map((line, i) => {
                if (line.startsWith("### ")) {
                  return (
                    <h3 key={i} className="pt-2 text-base font-bold">
                      {line.replace("### ", "")}
                    </h3>
                  );
                }
                if (line.startsWith("## ")) {
                  return (
                    <h2 key={i} className="pt-3 text-lg font-semibold">
                      {line.replace("## ", "")}
                    </h2>
                  );
                }
                if (line.startsWith("- ")) {
                  const text = line.replace("- ", "");
                  const linkMatch = text.match(/\[([^\]]+)\]\(([^)]+)\)/);
                  return (
                    <li key={i} className="mr-5 list-disc text-muted">
                      {linkMatch ? (
                        <Link
                          href={linkMatch[2]}
                          className="text-accent hover:underline"
                        >
                          {linkMatch[1]}
                        </Link>
                      ) : (
                        text
                      )}
                    </li>
                  );
                }
                // لینک داخلی داخل پاراگراف
                const linkMatch = line.match(/\[([^\]]+)\]\(([^)]+)\)/);
                if (linkMatch) {
                  const [full, label, href] = linkMatch;
                  const before = line.slice(0, line.indexOf(full));
                  const after = line.slice(line.indexOf(full) + full.length);
                  return (
                    <p key={i}>
                      {before}
                      <Link
                        href={href}
                        className="font-bold text-accent hover:underline"
                      >
                        {label}
                      </Link>
                      {after}
                    </p>
                  );
                }
                return <p key={i}>{line}</p>;
              })}
          </div>

          {/* اشتراک‌گذاری / بازگشت */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <Link
              href={`/blog/category/${post.categorySlug}`}
              className="btn-ghost !py-1.5 text-xs"
            >
              <Icon name="tag" size={14} />
              همه مطالب {post.category}
            </Link>
            <Link href="/blog" className="text-xs text-accent hover:underline">
              بازگشت به وبلاگ
            </Link>
          </footer>
        </article>

        {/* مطالب مرتبط */}
        {related.length > 0 && (
          <section className="mx-auto max-w-4xl space-y-4 border-t border-line pt-8">
            <h2 className="text-base font-semibold">مطالب مرتبط</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {related.map((p) => (
                <Link
                  key={p.id}
                  href={`/blog/${p.slug}`}
                  className="card group flex flex-col gap-2 p-4 transition-colors hover:border-accent/50"
                >
                  <span className="text-xs font-bold leading-6 transition-colors group-hover:text-accent">
                    {p.title}
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-5 text-muted">
                    {p.excerpt}
                  </span>
                  <span className="mt-auto pt-1 text-[12px] text-muted">
                    {faDate(p.publishedAt)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* دسته‌های دیگر — تقویت لینک داخلی */}
        {otherCats.length > 0 && (
          <section className="mx-auto max-w-4xl space-y-3 border-t border-line pt-8">
            <h2 className="text-sm font-semibold">موضوعات دیگر</h2>
            <div className="flex flex-wrap gap-2">
              {otherCats.map((c) => (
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
            </div>
          </section>
        )}
      </div>
    </PublicShell>
  );
}
