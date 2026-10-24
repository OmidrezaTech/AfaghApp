import type { MetadataRoute } from "next";
import { getCategories, getPosts, getServices } from "@/lib/publicApi";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

// sitemap باید همیشه تازه باشد؛ در زمان build سرویس‌ها بالا نیستند
// و prerender باعث می‌شود لیست خالی ایندکس شود.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, services, categories] = await Promise.all([
    getPosts(),
    getServices(),
    getCategories(),
  ]);
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE}/services`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/services/price`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
  ];

  const servicePages: MetadataRoute.Sitemap = services.map((s) => ({
    url: `${BASE}/services/${s.slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const postPages: MetadataRoute.Sitemap = posts.map((p) => ({
    url: `${BASE}/blog/${p.slug}`,
    lastModified: p.publishedAt ? new Date(p.publishedAt) : now,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  // صفحات دسته‌بندی وبلاگ — ورودی مهم برای ایندکس موضوعی
  const categoryPages: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${BASE}/blog/category/${c.slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  return [...staticPages, ...servicePages, ...postPages, ...categoryPages];
}
