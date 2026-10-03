import { AnnouncementBar, SiteFooter, SiteNav } from "@/components/marketing/chrome";
import { getAnnouncements, getCategories, getServices, getSite } from "@/lib/publicApi";

/** هدر و فوتر صفحات عمومی (معرفی/وبلاگ/خدمات/تماس) — بدون نیاز به ورود */
export default async function PublicShell({ children }: { children: React.ReactNode }) {
  // اطلاعیه‌های عمومی بالای همه صفحات عمومی نمایش داده می‌شوند
  const [announcements, site, services, blogs] = await Promise.all([
    getAnnouncements(),
    getSite(),
    getServices(),
    getCategories(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav
        siteName={site.siteName}
        services={services.map((s) => ({ name: s.name, slug: s.slug, count: s.items.length }))}
        blogs={blogs.map((b) => ({ name: b.name, slug: b.slug, count: b.count }))}
      />

      <AnnouncementBar items={announcements} />

      <main className="flex-1 py-8 sm:py-12 lg:py-16">
        <div className="wrap">{children}</div>
      </main>

      <SiteFooter site={{ siteName: site.siteName, phone: site.phone, email: site.email, address: site.address }} />
    </div>
  );
}
