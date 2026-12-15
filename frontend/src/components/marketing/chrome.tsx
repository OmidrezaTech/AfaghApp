"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import ThemeToggle from "@/components/ThemeToggle";

const menu = [
  { href: "/", label: "صفحهٔ اصلی", icon: "home" },
  { href: "/services", label: "خدمات و تعرفه‌ها", icon: "briefcase" },
  { href: "/blog", label: "وبلاگ", icon: "doc" },
  { href: "/announcements", label: "اطلاعیه‌ها", icon: "bell" },
  { href: "/about", label: "دربارهٔ آفاق", icon: "info" },
  { href: "/contact", label: "تماس با ما", icon: "headset" },
];

export function SiteNav({ siteName = "آفاق‌اپ" }: { siteName?: string }) {
  const pathname = usePathname();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const closeMenu = () => setOpen(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1200px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  const activeHref = menu.find(({ href }) => href === pathname)?.href ??
    menu.find(({ href }) => href !== "/" && pathname.startsWith(`${href}/`))?.href;
  const links = (compact: boolean) => (
    <nav className="site-header-links" aria-label="منوی سایت">
      <ul>
        {menu.map(({ href, label, icon }) => (
          <li key={href} className="site-header-item">
            <div className="site-header-link-row">
              <Link href={href} onClick={closeMenu} aria-current={activeHref === href ? "page" : undefined}>
                {compact && <Icon name={icon} size={20} />}
                <span>{label}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </nav>
  );
  return (
    <>
      <header
        className="site-navigation sticky top-0 z-40 border-b border-line"
      >
        <div className="sticky-veil">
          <div className="site-nav-inner wrap flex h-[72px] items-center gap-3">
            <button
              ref={trigger}
              type="button"
              className="site-menu-trigger btn-ghost btn-icon"
              aria-label={open ? "بستن منو" : "باز کردن منو"}
              aria-controls="site-mobile-menu"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              <Icon name={open ? "x" : "menu"} size={22} />
            </button>
            <Link href="/" className="site-brand site-wordmark">{siteName}</Link>
            <div className="site-header-desktop">{links(false)}</div>
            <div className="site-nav-actions mr-auto flex items-center gap-2">
              <div className="hidden sm:block">
                <ThemeToggle compact />
              </div>
              <Link href="/login" className="btn-primary btn-sm">
                ثبت درخواست
                <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>
        </div>
      </header>
      <Dialog
        open={open}
        onClose={closeMenu}
        side
        className="site-menu-drawer"
        title={<span className="site-wordmark">{siteName}</span>}
      >
        <div id="site-mobile-menu" className="site-compact-menu">
          {links(true)}
          <div className="site-compact-menu-actions">
            <Link href="/login" className="text-link" onClick={closeMenu}>
              <Icon name="user" size={17} />
              ورود به حساب
              <Icon name="arrow" size={15} />
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </Dialog>
    </>
  );
}

/** فوتر مشترک صفحات بازاریابی — چند ستونه روی دسکتاپ */
export function SiteFooter({
  site,
}: {
  site: { siteName: string; phone?: string; email?: string; address?: string };
}) {
  const cols = [
    {
      title: "خدمات",
      links: [
        { href: "/services", label: "خدمات و تعرفه‌ها" },
        { href: "/app", label: "پیگیری سفارش" },
      ],
    },
    {
      title: "آفاق‌اپ",
      links: [
        { href: "/about", label: "درباره ما" },
        { href: "/contact", label: "تماس با ما" },
        { href: "/login", label: "ورود / ثبت‌نام" },
      ],
    },
    {
      title: "محتوا",
      links: [
        { href: "/blog", label: "وبلاگ" },
        { href: "/announcements", label: "اطلاعیه‌ها" },
        { href: "/#faq", label: "سوالات متداول" },
      ],
    },
  ];

  return (
    <footer className="site-footer mt-auto border-t border-line bg-brand text-bg">
      <div className="wrap grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(3,1fr)] lg:py-16">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <Image
              src="/afagh-logo.png"
              alt=""
              width={34}
              height={34}
              loading="lazy"
              className="rounded-xl"
            />
            <span className="text-base font-bold">{site.siteName}</span>
          </div>
          <p className="max-w-xs text-xs leading-7 text-bg/70">
            درخواست خدمات اداری را آنلاین ثبت کنید، فاکتور را ببینید و مراحل
            انجام کار را از پنل خودتان پیگیری کنید.
          </p>
          {site.phone && (
            <a
              href={`tel:${site.phone}`}
              className="block text-xs font-bold text-bg"
              dir="ltr"
            >
              {site.phone}
            </a>
          )}
        </div>
        {cols.map((c) => (
          <nav key={c.title} className="space-y-2.5">
            <span className="text-xs font-bold">{c.title}</span>
            <ul className="space-y-2">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-xs text-bg/70 transition-colors hover:text-bg"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-ink/10">
        <div className="wrap flex flex-wrap items-center justify-between gap-2 py-5 text-[13px] text-bg/60">
          <p>
            © {new Date().getFullYear()} {site.siteName} — ثبت و پیگیری آنلاین
            خدمات اداری
          </p>
          {site.address && <p>{site.address}</p>}
        </div>
      </div>
    </footer>
  );
}
