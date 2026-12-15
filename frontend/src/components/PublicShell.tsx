import { SiteFooter, SiteNav } from "@/components/marketing/chrome";
import { getSite } from "@/lib/publicApi";

/** هدر و فوتر صفحات عمومی (معرفی/وبلاگ/خدمات/تماس) — بدون نیاز به ورود */
export default async function PublicShell({ children }: { children: React.ReactNode }) {
  const site = await getSite();

  return (
    <div className="site-public-page flex min-h-screen flex-col">
      <SiteNav siteName={site.siteName} />

      <main className="flex-1 py-8 sm:py-12 lg:py-16">
        <div className="wrap">{children}</div>
      </main>

      <SiteFooter site={{ siteName: site.siteName, phone: site.phone, email: site.email, address: site.address }} />
    </div>
  );
}
