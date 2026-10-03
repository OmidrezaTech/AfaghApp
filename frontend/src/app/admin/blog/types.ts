export interface PostRow {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  authorName: string;
  isPublished: boolean;
  publishedAt: string | null;
  body?: string;
  seoTitle?: string;
  seoDescription?: string;
}

/** دسته‌بندی وبلاگ — کاملاً از دیتابیس (مالک خودش می‌سازد، ویرایش و حذف می‌کند) */
export interface CategoryRow {
  id: number | null;
  name: string;
  slug: string;
  description: string;
  count: number;
  publishedCount: number;
  sortOrder: number;
  isActive: boolean;
}

/** نتیجه تحلیل سئو متن */
export interface SeoReport {
  score: number;
  grade: string;
  gradeTone: "success" | "warn" | "bad";
  checks: { name: string; got: number; max: number; percent: number }[];
  tips: { level: "bad" | "warn" | "info" | "success"; text: string }[];
  metrics: {
    words: number;
    h2: number;
    h3: number;
    bullets: number;
    links: number;
    paragraphs: number;
    readMinutes: number;
    titleLength: number;
    descriptionLength: number;
  };
}
