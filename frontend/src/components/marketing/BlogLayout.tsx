import Link from "next/link";
import Icon from "@/components/Icon";
import type { BlogCategory, BlogPost } from "@/lib/publicApi";
import { faDate } from "@/lib/types";

export default function BlogLayout({ categories, activeCategory, children }: {
  categories: BlogCategory[];
  activeCategory?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_220px] lg:grid-cols-[minmax(0,1fr)_240px]">
      {categories.length > 0 && (
        <aside className="card p-4 md:sticky md:top-24 md:col-start-2 md:row-start-1">
          <nav aria-label="دسته‌بندی مطالب">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><Icon name="tag" size={17} /> دسته‌بندی مطالب</h2>
            <ul className="space-y-1">
              <li>
                <Link href="/blog" aria-current={!activeCategory ? "page" : undefined}
                  className="block rounded-lg px-3 py-2 text-sm hover:bg-panel2 aria-[current=page]:bg-accent/10 aria-[current=page]:text-accent">
                  همهٔ مطالب
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link href={`/blog/category/${category.slug}`} aria-current={activeCategory === category.slug ? "page" : undefined}
                    className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm hover:bg-panel2 aria-[current=page]:bg-accent/10 aria-[current=page]:text-accent">
                    {category.name}
                    <span className="text-xs text-muted">{category.count.toLocaleString("fa-IR")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      )}
      <div className={`min-w-0 space-y-4 md:col-start-1 md:row-start-1 ${categories.length ? "" : "md:col-span-2"}`}>
        {children}
      </div>
    </div>
  );
}

export function BlogCards({ posts }: { posts: BlogPost[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {posts.map((post) => (
        <article className="card flex min-w-0 flex-col gap-3 p-5" key={post.id}>
          <Link href={`/blog/category/${post.categorySlug}`} className="w-fit text-xs font-semibold text-accent hover:underline">
            {post.category}
          </Link>
          <h2 className="text-base font-bold leading-7">
            <Link href={`/blog/${post.slug}`} className="hover:text-accent">{post.title}</Link>
          </h2>
          {post.excerpt && <p className="text-sm leading-7 text-muted">{post.excerpt}</p>}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
            <span>{post.authorName}</span>
            {post.publishedAt && <time dateTime={post.publishedAt}>{faDate(post.publishedAt)}</time>}
          </div>
        </article>
      ))}
    </div>
  );
}
