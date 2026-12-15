import { SiteFooter, SiteNav } from "@/components/marketing/AfChrome";
import { getServices, getSite } from "@/lib/publicApi";

/** هدر و فوتر صفحات عمومی (معرفی/وبلاگ/خدمات/تماس) — بدون نیاز به ورود */
export default async function PublicShell({ children }: { children: React.ReactNode }) {
  const [site, categories] = await Promise.all([getSite(), getServices()]);

  return (
    <div className="af-public flex min-h-screen flex-col">
      <SiteNav siteName={site.siteName} categories={categories} />

      <main className="flex-1 py-8 sm:py-12 lg:py-16">
        <div className="af-wrap">{children}</div>
      </main>

      <SiteFooter site={{ siteName: site.siteName, phone: site.phone, email: site.email, address: site.address }} />
    </div>
  );
}
