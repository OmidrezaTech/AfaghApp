import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/blog", "/services", "/contact"],
      // پنل‌های کاربری نباید ایندکس شوند
      disallow: ["/app", "/admin", "/operator", "/institute", "/support", "/profile", "/login", "/pending", "/register-operator"],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
