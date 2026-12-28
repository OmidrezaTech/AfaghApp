import Link from "next/link";
import Icon from "@/components/Icon";
import PublicNavInteractions, { PublicNavLinks } from "./PublicNavInteractions";
import type { ServiceRow } from "@/lib/publicApi";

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

export function SiteNav({
  siteName = "آفاق‌اپ",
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
          <PublicNavLinks />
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
            <PublicNavLinks compact />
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
