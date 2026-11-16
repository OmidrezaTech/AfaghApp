"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import ThemeToggle from "@/components/ThemeToggle";

/** دسته‌بندی‌های وبلاگ/خدمات برای زیرمنو */
export interface NavCat {
  name: string;
  slug: string;
  count?: number;
}

type Menu =
  | { key: string; label: string; href: string }
  | {
      key: string;
      label: string;
      href: string;
      children: { label: string; href: string; count?: number }[];
    };

/** ساخت منوی سایت: خدمات و وبلاگ زیرمنو دارند، بقیه لینک ساده */
function buildMenu(services: NavCat[], blogs: NavCat[]): Menu[] {
  const menu: Menu[] = [
    {
      key: "services",
      label: "خدمات",
      href: "/services",
      children: services.map((s) => ({
        label: s.name,
        href: `/services/${s.slug}`,
        count: s.count,
      })),
    },
    { key: "workflow", label: "نحوه کار", href: "/#workflow" },
    { key: "price", label: "قیمت خدمات", href: "/services/price" },
    {
      key: "blog",
      label: "وبلاگ",
      href: "/blog",
      children: blogs.map((b) => ({
        label: b.name,
        href: `/blog/category/${b.slug}`,
        count: b.count,
      })),
    },
    { key: "contact", label: "ارتباط با ما", href: "/contact" },
  ];
  return menu;
}

const menuIcons: Record<string, string> = {
  home: "home",
  services: "briefcase",
  workflow: "clock",
  price: "tag",
  blog: "doc",
  contact: "headset",
  about: "info",
};

/** Desktop links stay in the header; compact screens use a right-side drawer. */
export function SiteNav({
  siteName = "آفاق‌اپ",
  services = [],
  blogs = [],
}: {
  siteName?: string;
  services?: NavCat[];
  blogs?: NavCat[];
}) {
  const pathname = usePathname();
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const keyboardMenu = useRef<string | null>(null);
  const menu: Menu[] = [
    { key: "home", label: "صفحهٔ اصلی", href: "/" },
    ...buildMenu(services, blogs),
    { key: "about", label: "دربارهٔ آفاق", href: "/about" },
  ];
  const closeMenu = () => {
    setOpen(false);
    setOpenGroup(null);
  };
  useEffect(closeMenu, [pathname]);
  useEffect(() => {
    if (!openGroup || !keyboardMenu.current) return;
    document
      .getElementById(`${keyboardMenu.current}-site-${openGroup}`)
      ?.querySelector<HTMLAnchorElement>("a")
      ?.focus();
    keyboardMenu.current = null;
  }, [openGroup]);
  useEffect(() => {
    if (open || !openGroup) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) closeMenu();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      root.current
        ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
        ?.focus();
      closeMenu();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, openGroup]);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1200px)");
    const closeOnDesktop = () => {
      if (desktop.matches) closeMenu();
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);
  const isActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  const links = (surface: string) => (
    <nav className="site-header-links" aria-label="منوی سایت">
      <ul>
        {menu.map((item) => (
          <li key={item.key} className="site-header-item">
            <div className="site-header-link-row">
              {"children" in item ? (
                <button
                  type="button"
                  className="site-nav-dropdown-trigger"
                  aria-label={`زیرمنوی ${item.label}`}
                  aria-expanded={openGroup === item.key}
                  aria-controls={`${surface}-site-${item.key}`}
                  data-active={isActive(item.href) || undefined}
                  onClick={() =>
                    setOpenGroup(openGroup === item.key ? null : item.key)
                  }
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowDown") return;
                    event.preventDefault();
                    if (openGroup === item.key) {
                      document
                        .getElementById(`${surface}-site-${item.key}`)
                        ?.querySelector<HTMLAnchorElement>("a")
                        ?.focus();
                    } else {
                      keyboardMenu.current = surface;
                      setOpenGroup(item.key);
                    }
                  }}
                >
                  {surface === "compact" && (
                    <Icon name={menuIcons[item.key] || "doc"} size={20} />
                  )}
                  <span>{item.label}</span>
                  <Icon name="down" size={15} />
                </button>
              ) : (
                <Link
                  href={item.href}
                  onClick={closeMenu}
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  {surface === "compact" && (
                    <Icon name={menuIcons[item.key] || "doc"} size={20} />
                  )}
                  <span>{item.label}</span>
                </Link>
              )}
            </div>
            {"children" in item && openGroup === item.key && (
              <ul
                id={`${surface}-site-${item.key}`}
                className="site-header-submenu"
              >
                <li className="site-submenu-overview">
                  <Link
                    href={item.href}
                    onClick={closeMenu}
                    aria-current={pathname === item.href ? "page" : undefined}
                  >
                    <span>
                      {item.key === "blog" ? "همهٔ نوشته‌ها" : "همهٔ خدمات"}
                    </span>
                    <Icon name="arrow" size={16} />
                  </Link>
                </li>
                {item.children.length > 0 &&
                  item.children.map((child) => (
                    <li key={child.href}>
                      <Link
                        href={child.href}
                        onClick={closeMenu}
                        aria-current={isActive(child.href) ? "page" : undefined}
                      >
                        <span>{child.label}</span>
                        {child.count != null && (
                          <small>{child.count.toLocaleString("fa-IR")}</small>
                        )}
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
  return (
    <>
      <header
        ref={root}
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
              onClick={() => {
                setOpen(!open);
                setOpenGroup(null);
              }}
            >
              <Icon name={open ? "x" : "menu"} size={22} />
            </button>
            <Link href="/" className="site-brand flex items-center gap-2.5">
              <Image
                src="/afagh-logo.png"
                alt=""
                width={38}
                height={38}
                className="rounded-xl"
              />
              <span className="text-[17px] font-semibold">{siteName}</span>
            </Link>
            <div className="site-header-desktop">{links("desktop")}</div>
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
        title={
          <span className="flex items-center gap-2.5">
            <Image
              src="/afagh-logo.png"
              alt=""
              width={32}
              height={32}
              className="rounded-lg"
            />
            {siteName}
          </span>
        }
      >
        <div id="site-mobile-menu" className="site-compact-menu">
          {links("compact")}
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

/** بنر اطلاعیه‌های عمومی (خبر مهم خدمات) — در صفحات عمومی سایت */
export function AnnouncementBar({
  items,
}: {
  items: {
    id: number;
    title: string;
    body: string;
    level: string;
    link: string | null;
    linkLabel: string | null;
  }[];
}) {
  if (!items.length) return null;
  const a = items[0];
  const tone =
    a.level === "danger"
      ? "border-danger/40 bg-danger/10"
      : a.level === "warn"
        ? "border-warn/40 bg-warn/10"
        : a.level === "success"
          ? "border-success/40 bg-success/10"
          : "border-accent/40 bg-accent/10";
  const iconTone =
    a.level === "danger"
      ? "text-danger"
      : a.level === "warn"
        ? "text-warn"
        : a.level === "success"
          ? "text-success"
          : "text-accent";

  return (
    <div className={`border-b ${tone}`}>
      <div className="wrap flex items-start gap-3 py-2.5">
        <Icon name="bell" size={16} className={`mt-0.5 shrink-0 ${iconTone}`} />
        <div className="min-w-0 flex-1 text-xs leading-6">
          <span className="font-semibold">{a.title}</span>
          {a.body && <span className="text-muted"> — {a.body}</span>}
        </div>
        {a.link && (
          <Link
            href={a.link}
            className={`flex shrink-0 items-center gap-1 text-[13px] font-bold ${iconTone} hover:underline`}
          >
            {a.linkLabel ?? "مشاهده"}
            <Icon name="forward" size={12} />
          </Link>
        )}
      </div>
    </div>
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
        { href: "/services", label: "همه خدمات" },
        { href: "/services/price", label: "تعرفه‌ها" },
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
