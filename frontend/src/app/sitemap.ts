import type { MetadataRoute } from "next";
import { getCategories, getPosts, getServices } from "@/lib/publicApi";
import { siteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, services, categories] = await Promise.all([
    getPosts(),
    getServices(),
    getCategories(),
  ]);
  const staticPages = ["/", "/services", "/about", "/contact", "/blog", "/announcements"];
  const paths = [
    ...staticPages,
    ...services.map((service) => `/services/${service.slug}`),
    ...posts.map((post) => `/blog/${post.slug}`),
    ...categories.map((category) => `/blog/category/${category.slug}`),
  ];
  return paths.map((path) => ({ url: `${siteUrl}${path}` }));
}
