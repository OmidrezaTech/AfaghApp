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

/** هدر مشترک صفحات عمومی — دسکتاپ با زیرمنو، موبایل با کشوی همبرگری */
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
  const navigation = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const menu = buildMenu(services, blogs);

  // با تغییر مسیر کشو و زیرمنوها بسته شود
  useEffect(() => {
    setOpen(false);
    setDrop(null);
    setHovered(null);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrop(null);
        setHovered(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!navigation.current?.contains(event.target as Node)) {
        setDrop(null);
        setHovered(null);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const dropOpen = (key: string) => hovered === key || drop === key;

  return (
    <>
      {/* ================= هدر ================= */}
      <header
        ref={navigation}
        className="site-navigation sticky top-0 z-40 border-b border-line"
      >
        <div className="sticky-veil">
          <div className="site-nav-inner wrap flex h-[72px] items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="site-brand flex shrink-0 items-center gap-2.5"
            >
              <Image
                src="/afagh-logo.png"
                alt={siteName}
                width={38}
                height={38}
                className="rounded-2xl"
              />
              <span className="text-[17px] font-semibold tracking-tight">
                {siteName}
                <small>همراه کارهای اداری شما</small>
              </span>
            </Link>

            {/* ناوبری دسکتاپ */}
            <nav
              className="site-nav-menu mr-5 hidden items-center gap-1.5 lg:flex"
              aria-label="منوی سایت"
            >
              {menu.map((m) =>
                "children" in m ? (
                  <div
                    key={m.key}
                    className="relative"
                    onMouseEnter={() => setHovered(m.key)}
                    onMouseLeave={() =>
                      setHovered((h) => (h === m.key ? null : h))
                    }
                  >
                    <div className="flex items-center">
                      <Link
                        href={m.href}
                        className={`rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
                          isActive(m.href)
                            ? "bg-ink/[0.06] text-ink"
                            : "text-muted hover:bg-ink/[0.04] hover:text-ink"
                        }`}
                      >
                        {m.label}
                      </Link>
                      {/* دکمه باز کردن زیرمنو — برای لمس و کیبورد هم کار می‌کند */}
                      <button
                        onClick={() =>
                          setDrop((d) => (d === m.key ? null : m.key))
                        }
                        aria-label={`زیرمنوی ${m.label}`}
                        aria-expanded={dropOpen(m.key)}
                        className="-mr-2 rounded-lg p-1 text-muted transition-colors hover:text-ink"
                      >
                        <Icon
                          name="down"
                          size={13}
                          className={`opacity-60 transition-transform duration-200 ${dropOpen(m.key) ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>
                    {/* زیرمنوی دسکتاپ: با هاور یا کلیک باز می‌شود */}
                    {dropOpen(m.key) && (
                      <div className="absolute right-0 top-full z-50 w-64 pt-2">
                        <div className="card animate-slide-down !p-1.5 shadow-lift">
                          {m.children.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-muted">
                              به‌زودی
                            </p>
                          ) : (
                            m.children.map((c) => (
                              <Link
                                key={c.href}
                                href={c.href}
                                className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-[13px] text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink"
                              >
                                <span className="truncate">{c.label}</span>
                                {c.count !== undefined && (
                                  <span className="badge shrink-0 bg-ink/[0.06] text-muted">
                                    {c.count.toLocaleString("fa-IR")}
                                  </span>
                                )}
                              </Link>
                            ))
                          )}
                          <Link
                            href={m.href}
                            className="mt-1 flex items-center gap-1.5 border-t border-line px-3 pt-2.5 text-[12px] font-bold text-accent"
                          >
                            همه {m.label === "وبلاگ" ? "مطالب" : "خدمات"}
                            <Icon name="forward" size={12} />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    key={m.key}
                    href={m.href}
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive(m.href)
                        ? "bg-ink/[0.06] text-ink"
                        : "text-muted hover:bg-ink/[0.04] hover:text-ink"
                    }`}
                  >
                    {m.label}
                  </Link>
                ),
              )}
            </nav>

            <div className="site-nav-actions mr-auto flex items-center gap-2">
              <Link
                href="/login"
                className="btn-ghost btn-sm hidden sm:inline-flex"
              >
                ورود به حساب
              </Link>
              <Link href="/login" className="btn-primary btn-sm">
                ثبت درخواست
                <Icon name="arrow" size={14} />
              </Link>
              <div className="hidden sm:block">
                <ThemeToggle compact />
              </div>
              {/* دکمه همبرگری — فقط موبایل */}
              <button
                onClick={() => setOpen(true)}
                aria-label="باز کردن منو"
                className="btn-ghost btn-icon lg:hidden"
              >
                <span className="flex flex-col items-start justify-center gap-[3px]">
                  <span className="block h-[2px] w-4 rounded-full bg-current" />
                  <span className="block h-[2px] w-3 rounded-full bg-current" />
                  <span className="block h-[2px] w-4 rounded-full bg-current" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ================= کشوی موبایل ================= */}
      {open && (
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={siteName}
          drawer
        >
          {/* لینک‌ها با اسکرول مستقل */}
          <nav
            className="nav-scroll flex-1 px-3 py-3"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            <ul className="space-y-1">
              {menu.map((m) => (
                <li key={m.key}>
                  {"children" in m ? (
                    <>
                      <div className="flex items-stretch gap-1">
                        <Link
                          href={m.href}
                          className={`tap flex flex-1 items-center justify-between rounded-xl px-3 text-[15px] font-bold ${
                            isActive(m.href)
                              ? "bg-ink/[0.06] text-ink"
                              : "text-ink"
                          }`}
                        >
                          {m.label}
                        </Link>
                        <button
                          onClick={() =>
                            setOpenGroup((g) => (g === m.key ? null : m.key))
                          }
                          aria-label={`زیرمنوی ${m.label}`}
                          aria-expanded={openGroup === m.key}
                          className="tap flex w-12 shrink-0 items-center justify-center rounded-xl border border-line text-muted"
                        >
                          <Icon
                            name="down"
                            size={15}
                            className={`transition-transform duration-200 ${
                              openGroup === m.key ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>
                      {openGroup === m.key && (
                        <ul className="mt-1 space-y-0.5 border-r-2 border-accent/30 pr-2">
                          {m.children.length === 0 && (
                            <li className="px-3 py-2.5 text-xs text-muted">
                              به‌زودی
                            </li>
                          )}
                          {m.children.map((c) => (
                            <li key={c.href}>
                              <Link
                                href={c.href}
                                className="tap flex items-center justify-between rounded-lg px-3 text-[14px] text-muted active:bg-ink/[0.05]"
                              >
                                <span className="truncate">{c.label}</span>
                                {c.count !== undefined && (
                                  <span className="badge bg-ink/[0.06] text-muted">
                                    {c.count.toLocaleString("fa-IR")}
                                  </span>
                                )}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : (
                    <Link
                      href={m.href}
                      className={`tap flex items-center rounded-xl px-3 text-[15px] font-bold ${
                        isActive(m.href) ? "bg-ink/[0.06] text-ink" : "text-ink"
                      }`}
                    >
                      {m.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="px-3">
            <ThemeToggle />
          </div>
          {/* پایین کشو: دکمه‌های اصلی */}
          <div className="space-y-2 border-t border-line p-3">
            <Link href="/login" className="btn-primary w-full !py-3">
              <Icon name="bolt" size={16} />
              ثبت سفارش / ورود
            </Link>
            <Link href="/services/price" className="btn-ghost w-full !py-3">
              قیمت خدمات
            </Link>
          </div>
        </Dialog>
      )}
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
            className={`flex shrink-0 items-center gap-1 text-[11px] font-bold ${iconTone} hover:underline`}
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
        <div className="wrap flex flex-wrap items-center justify-between gap-2 py-5 text-[11px] text-bg/60">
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
