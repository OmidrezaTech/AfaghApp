import Link from "next/link";
import Icon from "@/components/Icon";
import PublicNavInteractions from "./PublicNavInteractions";
import { catalogGroup, categoryHref, itemHref } from "@/lib/landingCatalog";
import type { ServiceRow } from "@/lib/publicApi";

const links = [
  { href: "/", label: "خانه" },
  { href: "/blog", label: "آموزش و وبلاگ" },
  { href: "/announcements", label: "اطلاعیه‌ها" },
  { href: "/contact", label: "تماس با ما" },
];

function Brand({ name, showLabel = false }: { name: string; showLabel?: boolean }) {
  return (
    <Link href="/" className="af-brand" aria-label={name}>
      <img src="/landing/logo.webp" width={200} height={143} alt="" />
      {showLabel && (
        <span>
          <b>آفاق‌اپ</b>
          <small>کافی‌نت آنلاین</small>
        </span>
      )}
    </Link>
  );
}

function ServiceMenu({ categories }: { categories: ServiceRow[] }) {
  return (
    <details className="af-megamenu">
      <summary>
        خدمات و تعرفه‌ها <Icon name="down" size={15} />
      </summary>
      <div className="af-menu-panel">
        <div className="af-menu-title">
          <strong>پیشخوان خدمات</strong>
          <Link className="af-text-link" href="/services">
            فهرست کامل <Icon name="arrow" size={17} />
          </Link>
        </div>
        <div className="af-menu-groups">
          {[
            { key: "admin", label: "ثبت‌نام و امور اداری" },
            { key: "specialist", label: "خدمات تخصصی" },
          ].map((family) => (
            <section key={family.key}>
              <h2>{family.label}</h2>
              <div className="af-menu-categories">
                {categories
                  .filter(
                    (category) => catalogGroup(category).family === family.key,
                  )
                  .map((category) => (
                    <div key={category.id}>
                      <Link
                        className="af-menu-category"
                        href={categoryHref(category)}
                      >
                        {category.name}
                      </Link>
                      <ul>
                        {category.items.map((item) => (
                          <li key={item.id}>
                            <Link href={itemHref(category, item)}>
                              {item.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </details>
  );
}

export function SiteNav({
  siteName = "آفاق‌اپ",
  categories = [],
}: {
  siteName?: string;
  categories?: ServiceRow[];
}) {
  return (
    <header className="af-header">
      <PublicNavInteractions />
      <div className="af-wrap af-header-inner">
        <Brand name={siteName} />
        <nav className="af-desktop-nav" aria-label="منوی سایت">
          <Link href={links[0].href}>{links[0].label}</Link>
          <ServiceMenu categories={categories} />
          {links.slice(1).map(({ href, label }) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        </nav>
        <Link className="af-btn af-header-login" href="/login">
          <Icon name="user" size={18} />
          <span>ورود به پنل</span>
        </Link>
        <details className="af-mobile-nav">
          <summary aria-label="منوی سایت">
            <Icon name="menu" size={24} />
          </summary>
          <nav aria-label="منوی موبایل">
            <ServiceMenu categories={categories} />
            <Link href="/#order-process">نحوه کار</Link>
            {links.map(({ href, label }) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({
  site,
}: {
  site: { siteName: string; phone?: string; email?: string; address?: string };
}) {
  const footerLinks = [
    ["/about", "درباره ما"],
    ["/#order-process", "فرایند ثبت سفارش"],
    ["/blog", "آموزش و راهنما"],
    ["/faq", "سوالات متداول"],
    ["/contact", "تماس با ما"],
    ["/login?track=1", "پیگیری سفارش"],
    ["/login", "پنل کاربری"],
  ];
  return (
    <footer className="af-footer">
      <div className="af-wrap">
        <div className="af-footer-grid">
          <div>
            <Brand name={site.siteName} showLabel />
            <p>ثبت و پیگیری غیرحضوری خدمات اداری، اینترنتی و تخصصی آفاق‌اپ.</p>
          </div>
          <nav aria-label="دسترسی سریع">
            <h2>دسترسی سریع</h2>
            {footerLinks.map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
          <div>
            <h2>راه‌های ارتباطی</h2>
            {site.phone && (
              <a href={`tel:${site.phone}`} dir="ltr">
                <Icon name="phone" size={17} /> {site.phone}
              </a>
            )}
            {site.email && (
              <a href={`mailto:${site.email}`} dir="ltr">
                {site.email}
              </a>
            )}
            {site.address && <p>{site.address}</p>}
            <Link href="/contact">تماس با پشتیبانی</Link>
          </div>
          <div>
            <h2>خدمات آفاق</h2>
            <Link href="/services">خدمات و تعرفه‌ها</Link>
            <Link href="/announcements">اطلاعیه‌های ثبت‌نام</Link>
            <Link href="/faq">راهنمای هزینه و پرداخت</Link>
          </div>
        </div>
        <div className="af-footer-baseline">
          ©{" "}
          {new Date()
            .getFullYear()
            .toLocaleString("fa-IR", { useGrouping: false })}{" "}
          {site.siteName}
        </div>
      </div>
    </footer>
  );
}
