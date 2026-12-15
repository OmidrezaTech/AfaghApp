import "server-only";

/** آدرس بک‌اند برای fetch سمت سرور (fetch مستقیم، بدون نیاز به لاگین). */
const SERVER_API = process.env.API_PROXY_TARGET || "http://backend:8000";

async function get<T>(path: string, fallback: T, revalidate = 60): Promise<T> {
  try {
    const res = await fetch(`${SERVER_API}${path}`, {
      // داده کم‌تغییر است؛ ۶۰ ثانیه cache کافی است و به SEO آسیب نمی‌زند
      next: { revalidate },
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export interface SiteContent {
  siteName: string;
  tagline: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  categories: { name: string; icon: string | null }[];
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  /** اسلاگ URL دسته‌بندی — از بک‌اند می‌آید تا فارسی/لاتین ناسازگاری پیش نیاید */
  categorySlug: string;
  authorName: string;
  coverImage: string | null;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
  body?: string;
}

export const getSite = () =>
  get<SiteContent>("/api/content/site", {
    siteName: "آفاق‌اپ",
    tagline: "خدمات اداری، مرحله‌به‌مرحله",
    description: "درخواست خدمات اداری را آنلاین ثبت کنید، فاکتور را پیش از شروع ببینید و مراحل انجام سفارش را در پنل پیگیری کنید.",
    phone: "",
    email: "",
    address: "",
    categories: [],
  }, 0);

export interface BlogCategory {
  /** null برای دسته‌های قدیمی که فقط روی مقاله‌ها هستند و هنوز رکورد ندارند */
  id: number | null;
  name: string;
  slug: string;
  count: number;
  description: string;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  level: "info" | "success" | "warn" | "danger";
  link: string | null;
  linkLabel: string | null;
  publishedAt: string | null;
  startsAt: string | null;
  deadlineAt: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
}

export const getPosts = (limit?: number) =>
  get<BlogPost[]>(limit === undefined ? "/api/blog" : `/api/blog?limit=${limit}`, []);
export const getPost = (slug: string) => get<BlogPost | null>(`/api/blog/${slug}`, null);
export const getCategories = () => get<BlogCategory[]>("/api/blog/categories", []);
export const getPostsByCategory = (name: string) =>
  get<BlogPost[]>(`/api/blog?category=${encodeURIComponent(name)}`, []);
export const getAnnouncements = () => get<Announcement[]>("/api/content/announcements", [], 0);

export interface SiteStats {
  customers: number;
  operators: number;
  institutes: number;
  orders: number;
  ordersDone: number;
  services: number;
  serviceItems: number;
  conversations: number;
  /** فقط وقتی حداقل ۳ نظر ثبت شده باشد محاسبه می‌شود */
  avgRating: number | null;
  ratingCount: number;
}

export interface ServiceItemRow {
  id: number;
  name: string;
  slug?: string;
  price: number;
  description: string;
  coverImage?: string | null;
}

export interface ServiceRow {
  id: number;
  name: string;
  slug: string;
  description: string;
  items: ServiceItemRow[];
  ordersDone?: number;
}

const EMPTY_STATS: SiteStats = {
  customers: 0,
  operators: 0,
  institutes: 0,
  orders: 0,
  ordersDone: 0,
  services: 0,
  serviceItems: 0,
  conversations: 0,
  avgRating: null,
  ratingCount: 0,
};

export const getStats = () => get<SiteStats>("/api/content/stats", EMPTY_STATS);
export const getServices = () => get<ServiceRow[]>("/api/content/services", []);
export const getService = (slug: string) =>
  get<ServiceRow | null>(`/api/content/services/${slug}`, null);
export const getLanding = () => get<import("./landingContent").LandingData | null>("/api/content/landing", null, 0);
