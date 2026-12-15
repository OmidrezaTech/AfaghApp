import { useQuery } from "@tanstack/react-query";
import { ApiError, request } from "@/api/client";
import { apiOrigin } from "@/api/config";
import { offlineRead } from "@/offline/read";

export type Site = {
  siteName: string; tagline: string; description: string; phone: string; email: string; address: string;
  categories: { name: string; icon: string | null }[];
};
export type Service = {
  id: number; slug: string; name: string; description: string;
  items: { id: number; name: string; description: string; price: number }[];
};
export type Article = {
  id: number; slug: string; title: string; excerpt: string; category: string; categorySlug: string;
  authorName: string; publishedAt: string | null; body?: string; coverImage: string | null;
};
export type Category = { id: number | null; name: string; slug: string; count: number; description: string };
export type Announcement = {
  id: number; title: string; body: string; level: "info" | "success" | "warn" | "danger";
  link: string | null; linkLabel: string | null; publishedAt: string | null; startsAt: string | null;
  deadlineAt: string | null; sourceName: string | null; sourceUrl: string | null;
};

const week = 7 * 24 * 60 * 60 * 1000;
const publicKey = "public:" + (apiOrigin ?? "unconfigured");

function usePublic<T>(path: string, ttl = week, enabled = true) {
  const result = useQuery({
    queryKey: [publicKey, path],
    queryFn: ({ signal }) => offlineRead(publicKey, path, ttl, () => request<T>(path, { signal }), () => !signal.aborted),
    networkMode: "always",
    refetchOnReconnect: "always",
    enabled,
  });
  return result.error instanceof ApiError && [404, 410].includes(result.error.status)
    ? { ...result, data: undefined }
    : result;
}

export const useServices = () => usePublic<Service[]>("/api/content/services");
export const useService = (slug: string) => usePublic<Service>("/api/content/services/" + encodeURIComponent(slug), week, !!slug);
export const useArticles = (category?: string) => usePublic<Article[]>("/api/blog" + (category ? "?category=" + encodeURIComponent(category) : ""));
export const useArticle = (slug: string) => usePublic<Article>("/api/blog/" + encodeURIComponent(slug), week, !!slug);
export const useCategories = () => usePublic<Category[]>("/api/blog/categories");
export const useAnnouncements = () => usePublic<Announcement[]>("/api/content/announcements", 24 * 60 * 60 * 1000);
export const useSite = () => usePublic<Site>("/api/content/site");
