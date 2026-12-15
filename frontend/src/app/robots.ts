import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/siteUrl";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/blog", "/announcements", "/services", "/contact"],
      // پنل‌های کاربری نباید ایندکس شوند
      disallow: ["/app", "/admin", "/operator", "/institute", "/support", "/profile", "/login", "/pending", "/register-operator"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
