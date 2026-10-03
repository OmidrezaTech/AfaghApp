"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/store";
import { api, fileUrl } from "@/lib/api";
import RealtimeLayer from "@/components/RealtimeLayer";
import ToastHost from "@/components/ToastHost";
import ThemeToggle from "@/components/ThemeToggle";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import Icon from "@/components/Icon";
import type { Role, User } from "@/lib/types";

const ROLE_HOME: Record<Role, string> = {
  customer: "/app",
  operator: "/operator",
  institute_manager: "/institute",
  support: "/support",
  admin: "/admin",
};

type Item = { href: string; label: string; icon: string };
type Entry = Item | { label: string; icon: string; children: Item[] };

const isGroup = (e: Entry): e is { label: string; icon: string; children: Item[] } => "children" in e;

/** منوی پنل: گروه‌بندی شده تا زیرمنو جای تب را بگیرد و اسکرول‌بار کوتاه بماند */
const NAV: Record<Role, Entry[]> = {
  customer: [
    { href: "/app", label: "گفتگوها", icon: "chat" },
    { href: "/app/vault", label: "بانک مدارک", icon: "archive" },
    { href: "/app/complaints", label: "شکایات من", icon: "gavel" },
    { href: "/app/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  operator: [
    { href: "/operator", label: "خانه", icon: "home" },
    { href: "/operator/jobs", label: "کارهای من", icon: "box" },
    { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/operator/complaints", label: "شکایات من", icon: "gavel" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  institute_manager: [
    { href: "/institute", label: "خانه", icon: "home" },
    { href: "/operator", label: "دریافت کار", icon: "online" },
    {
      label: "موسسه من",
      icon: "building",
      children: [
        { href: "/institute/team", label: "اعضا و تیم", icon: "users" },
        { href: "/operator/jobs", label: "کارهای من", icon: "box" },
        { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
        { href: "/institute/complaints", label: "شکایات", icon: "gavel" },
      ],
    },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  support: [
    { href: "/support", label: "گفتگوها", icon: "headset" },
    { href: "/support/complaints", label: "شکایات", icon: "gavel" },
  ],
  admin: [
    { href: "/admin", label: "داشبورد", icon: "dashboard" },
    { href: "/admin/arbitration", label: "بازرسی و داوری", icon: "gavel" },
    {
      label: "مدیریت",
      icon: "users",
      children: [
        { href: "/admin/users", label: "کاربران", icon: "user" },
        { href: "/admin/staff", label: "کارمندان", icon: "badge" },
        { href: "/admin/institutes", label: "موسسات", icon: "building" },
        { href: "/admin/orders", label: "سفارش‌ها", icon: "box" },
      ],
    },
    {
      label: "مالی و خدمات",
      icon: "card",
      children: [
        { href: "/admin/payments", label: "مالی", icon: "wallet" },
        { href: "/admin/rate-card", label: "نرخنامه", icon: "tag" },
      ],
    },
    {
      label: "محتوا و اطلاع‌رسانی",
      icon: "clip",
      children: [
        { href: "/admin/blog", label: "مدیریت مطالب", icon: "clip" },
        { href: "/admin/blog/new", label: "مطلب جدید", icon: "plus" },
        { href: "/admin/blog/categories", label: "دسته‌بندی‌ها", icon: "tag" },
        { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: "bell" },
      ],
    },
    {
      label: "ارتباط با کاربران",
      icon: "chat",
      children: [
        { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
        { href: "/support", label: "پشتیبانی", icon: "headset" },
      ],
    },
    { href: "/admin/settings", label: "تنظیمات", icon: "gear" },
  ],
};

/** مسیرهایی که محتوایشان گفتگو/فرم است و نباید تا ۱۶۰۰px کش بیاید */
const NARROW = [
  "/app",
  "/operator",
  "/institute",
  "/support",
  "/profile",
  "/admin/chats",
  "/admin/arbitration",
  "/admin/settings",
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, token, logout, setUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  // گروه‌های باز در سایدبار؛ گروهی که مسیر فعلی داخل آن است همیشه باز می‌ماند
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  // منتظر hydrate شدن zustand-persist بمان تا توکنِ ذخیره‌شده از بین نرود
  const [hydratedState, setHydratedState] = useState(false);
  useEffect(() => {
    const unsub = useAuth.persist.onFinishHydration(() => setHydratedState(true));
    setHydratedState(useAuth.persist.hasHydrated());
    return unsub;
  }, []);

  useEffect(() => {
    if (hydratedState && !token) {
      router.replace("/login");
      return;
    }
    if (!token || !hydratedState) return;
    api
      .get<User>("/api/auth/me")
      .then((u) => {
        setUser(u);
        if (u.status === "pending" && pathname !== "/pending") {
          router.replace("/pending");
        } else if (u.status === "rejected") {
          logout();
          router.replace("/login?rejected=1");
        }
      })
      .catch(() => {
        logout();
        router.replace("/login");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, hydratedState]);

  // کشوی موبایل با تغییر مسیر بسته شود
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  const nav = useMemo(() => (user ? (NAV[user.role] ?? []) : []), [user]);

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-brand" />
      </div>
    );
  }

  const home = ROLE_HOME[user.role];
  // جدول‌ها و شبکه‌ها از کل عرض استفاده می‌کنند؛ گفتگو و فرم‌ها ستونی می‌مانند
  const wide = !NARROW.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isOpenGroup = (label: string) => openGroups.includes(label);

  const toggleGroup = (label: string) =>
    setOpenGroups((g) => (g.includes(label) ? g.filter((x) => x !== label) : [...g, label]));

  /** لینک آیتم؛ اگر مسیر فعال بود گروه والدش را باز کن */
  const linkClass = (active: boolean, sub = false) =>
    `flex items-center gap-3 rounded-xl text-[14px] transition-all duration-150 ${
      sub ? "py-2.5 pr-9 text-[13.5px] " : "px-3 py-2.5 font-semibold "
    }${active ? "bg-accent/10 text-accent" : "text-muted hover:bg-ink/[0.05] hover:text-ink"}`;

  const renderNav = (onNavigate?: () => void) => (
    <nav className="space-y-1">
      {nav.map((e) => {
        if (!isGroup(e)) {
          const active = pathname === e.href || (e.href !== home && pathname.startsWith(`${e.href}/`));
          return (
            <Link key={e.href} href={e.href} className={linkClass(active)} onClick={onNavigate}>
              <Icon name={e.icon} size={19} className={active ? "" : "opacity-70"} />
              {e.label}
            </Link>
          );
        }
        // گروه: اگر یکی از فرزندان فعال باشد، گروه باز و پررنگ است
        const childActive = e.children.some((c) => pathname === c.href || pathname.startsWith(`${c.href}/`));
        // وقتی یک فرزند دقیقاً مطابق است، فقط همان فعال شود (مثل /admin/blog/new در برابر /admin/blog)
        const hasExact = e.children.some((c) => pathname === c.href);
        const open = isOpenGroup(e.label) || childActive;
        return (
          <div key={e.label}>
            <button
              onClick={() => toggleGroup(e.label)}
              aria-expanded={open}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition-all duration-150 ${
                childActive ? "text-ink" : "text-muted hover:bg-ink/[0.05] hover:text-ink"
              }`}
            >
              <Icon name={e.icon} size={19} className={childActive ? "text-accent" : "opacity-70"} />
              <span className="flex-1 text-right">{e.label}</span>
              <Icon
                name="down"
                size={14}
                className={`opacity-50 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
              />
            </button>
            {open && (
              <div className="mt-1 space-y-0.5 border-r-2 border-accent/30 pr-2">
                {e.children.map((c) => {
                  const active = hasExact
                    ? pathname === c.href
                    : pathname === c.href || pathname.startsWith(`${c.href}/`);
                  return (
                    <Link
                      key={c.href}
                      href={c.href}
                      className={linkClass(active, true)}
                      onClick={onNavigate}
                    >
                      <Icon name={c.icon} size={15} className={active ? "" : "opacity-60"} />
                      {c.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  const userCard = (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
        {user.avatarUrl ? (
          <Image
            src={fileUrl(user.avatarUrl)!}
            alt="عکس پروفایل"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-full border border-line object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-panel2 text-muted">
            <Icon name="user" size={16} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-bold">{user.fullName}</div>
          <div className="truncate text-[11px] text-muted" dir="ltr">
            {user.phone}
          </div>
        </div>
        <ThemeToggle compact />
      </div>
      <Link
        href="/profile"
        onClick={() => setDrawer(false)}
        className={`btn-ghost w-full ${pathname === "/profile" ? "!border-brand text-accent" : ""}`}
      >
        <Icon name="user" size={16} /> پروفایل من
      </Link>
      <button
        className="btn-ghost w-full"
        onClick={() => {
          logout();
          router.replace("/login");
        }}
      >
        <Icon name="logout" size={16} /> خروج
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* لایه real-time سراسری + توست‌ها */}
      <RealtimeLayer />
      <ToastHost />

      {/* ================= سایدبار دسکتاپ ================= */}
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col border-l border-line lg:flex">
        <Link href={home} className="flex items-center gap-2.5 px-5 py-4">
          <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={34} height={34} className="rounded-xl" />
          <span className="text-[17px] font-black tracking-tight">آفاق‌اپ</span>
        </Link>
        {/* اسکرول مستقل و نازک: منو هرچقدر بلند شد، پروفایل و خروج سر جایشان می‌مانند */}
        <div className="nav-scroll min-h-0 flex-1 px-3 pb-2">{renderNav()}</div>
        <div className="border-t border-line p-3">{userCard}</div>
      </aside>

      {/* ================= محتوا ================= */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* هدر موبایل/تبلت */}
        <header className="appbar lg:hidden">
          <button
            onClick={() => setDrawer(true)}
            aria-label="باز کردن منو"
            className="btn-ghost btn-icon -mr-1"
          >
            <span className="flex flex-col items-start justify-center gap-[3px]">
              <span className="block h-[2px] w-4 rounded-full bg-current" />
              <span className="block h-[2px] w-3 rounded-full bg-current" />
              <span className="block h-[2px] w-4 rounded-full bg-current" />
            </span>
          </button>
          <Link href={home} className="flex items-center gap-2">
            <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={26} height={26} className="rounded-lg" />
            <span className="text-[15px] font-black">آفاق‌اپ</span>
          </Link>
          <div className="mr-auto flex items-center gap-1">
            {user.avatarUrl ? (
              <Link href="/profile" aria-label="پروفایل">
                <Image
                  src={fileUrl(user.avatarUrl)!}
                  alt="پروفایل"
                  width={30}
                  height={30}
                  className="h-[30px] w-[30px] rounded-full border border-line object-cover"
                />
              </Link>
            ) : (
              <Link href="/profile" aria-label="پروفایل" className="btn-ghost btn-icon">
                <Icon name="user" size={17} />
              </Link>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 pb-24 lg:pb-0">
          <div
            className={`mx-auto w-full space-y-5 px-4 py-4 sm:px-6 sm:py-6 lg:px-8 ${
              wide ? "max-w-shell" : "max-w-5xl"
            }`}
          >
            <AnnouncementBanner />
            {user.profileComplete === false &&
              (user.role === "customer" || user.role === "operator" || user.role === "institute_manager") && (
                <Link
                  href="/profile"
                  className="block rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs font-bold leading-6 text-warn"
                >
                  ⚠️ پروفایل شما کامل نیست — برای شروع کار، نام و کد ملی (و شبا برای اپراتورها) را از پروفایل تکمیل کنید.
                </Link>
              )}
            {children}
          </div>
        </main>
      </div>

      {/* ================= کشوی موبایل ================= */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="بستن منو"
            onClick={() => setDrawer(false)}
            className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[86%] max-w-xs animate-drawer-in flex-col border-l border-line bg-bg shadow-drawer">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <Link href={home} className="flex items-center gap-2.5">
                <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={30} height={30} className="rounded-lg" />
                <span className="font-black">آفاق‌اپ</span>
              </Link>
              <button onClick={() => setDrawer(false)} aria-label="بستن" className="btn-ghost btn-icon">
                <Icon name="x" size={18} />
              </button>
            </div>
            <div className="nav-scroll min-h-0 flex-1 px-3 py-3">{renderNav(() => setDrawer(false))}</div>
            <div className="border-t border-line p-3">{userCard}</div>
          </aside>
        </div>
      )}

      {/* ================= نوار پایین موبایل ================= */}
      <nav className="tabbar lg:hidden">
        {nav.slice(0, 3).map((e) => {
          // برای گروه‌ها، تب به اولین زیرمن اشاره می‌کند و برچسب همان زیرمنو را می‌گیرد
          const item = isGroup(e) ? e.children[0] : e;
          const active =
            pathname === item.href || (item.href !== home && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`tap flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium ${
                active ? "text-accent" : "text-muted"
              }`}
            >
              <Icon name={e.icon} size={21} />
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          );
        })}
        <button
          onClick={() => setDrawer(true)}
          className="tap flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium text-muted"
        >
          <Icon name="gear" size={21} />
          <span>منو</span>
        </button>
      </nav>
    </div>
  );
}
