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
import BrowserAppControls from "@/components/BrowserAppControls";
import Dialog from "@/components/Dialog";
import { Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import type { Role, User } from "@/lib/types";

const ROLE_HOME: Record<Role, string> = {
  customer: "/app",
  operator: "/operator",
  institute_manager: "/institute",
  support: "/admin",
  admin: "/admin",
};

const ROLE_FA: Record<Role, string> = {
  customer: "پنل مشتری",
  operator: "پنل اپراتور",
  institute_manager: "پنل مؤسسه",
  support: "پنل کارمندان",
  admin: "مدیریت آفاق",
};

type Item = { href: string; label: string; icon: string; perm?: string };
type Entry =
  Item | { label: string; icon: string; children: Item[]; perm?: string };

const isGroup = (
  e: Entry,
): e is { label: string; icon: string; children: Item[]; perm?: string } =>
  "children" in e;

/** منوی پنل: گروه‌بندی شده تا زیرمنو جای تب را بگیرد و اسکرول‌بار کوتاه بماند */
const NAV: Record<Role, Entry[]> = {
  customer: [
    { href: "/app", label: "درخواست‌های من", icon: "dashboard" },
    { href: "/app/vault", label: "بانک مدارک", icon: "archive" },
    { href: "/app/complaints", label: "پیگیری مشکلات", icon: "gavel" },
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
  // کارمند دقیقاً همان ساختار منوی مالک را می‌بیند، ولی هر آیتم به دسترسی
  // خودش گره خورده — پس فقط بخش‌های مجازش نمایش داده می‌شود.
  support: [
    { href: "/admin", label: "داشبورد", icon: "dashboard", perm: "dashboard" },
    {
      label: "ارتباط با کاربران",
      icon: "chat",
      perm: "chats",
      children: [
        { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
        { href: "/support", label: "پشتیبانی کاربران", icon: "headset" },
      ],
    },
    {
      label: "مدیریت",
      icon: "users",
      perm: "people",
      children: [
        { href: "/admin/users", label: "کاربران", icon: "user", perm: "users" },
        {
          href: "/admin/staff",
          label: "کارمندان",
          icon: "badge",
          perm: "staff",
        },
        {
          href: "/admin/institutes",
          label: "موسسات",
          icon: "building",
          perm: "institutes",
        },
        {
          href: "/admin/orders",
          label: "سفارش‌ها",
          icon: "box",
          perm: "orders",
        },
      ],
    },
    {
      label: "مالی و خدمات",
      icon: "card",
      perm: "money",
      children: [
        {
          href: "/admin/payments",
          label: "مالی",
          icon: "wallet",
          perm: "finance",
        },
        {
          href: "/admin/deposit-cards",
          label: "کارت‌های واریز",
          icon: "card",
          perm: "deposit_cards",
        },
        {
          href: "/admin/rate-card",
          label: "نرخنامه",
          icon: "tag",
          perm: "services",
        },
      ],
    },
    {
      label: "رسیدگی به مشکلات",
      icon: "gavel",
      perm: "dispute",
      children: [
        {
          href: "/support/complaints",
          label: "شکایات",
          icon: "gavel",
          perm: "complaints",
        },
        {
          href: "/admin/arbitration",
          label: "بازرسی و داوری",
          icon: "gavel",
          perm: "arbitration",
        },
      ],
    },
    {
      label: "محتوا و اطلاع‌رسانی",
      icon: "clip",
      perm: "content",
      children: [
        { href: "/admin/blog", label: "مدیریت مطالب", icon: "clip" },
        { href: "/admin/blog/new", label: "مطلب جدید", icon: "plus" },
        { href: "/admin/blog/categories", label: "دسته‌بندی‌ها", icon: "tag" },
        { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: "bell" },
      ],
    },
    {
      href: "/admin/settings",
      label: "تنظیمات",
      icon: "gear",
      perm: "settings",
    },
  ],
  admin: [
    { href: "/admin", label: "داشبورد", icon: "dashboard", perm: "dashboard" },
    {
      href: "/admin/arbitration",
      label: "بازرسی و داوری",
      icon: "gavel",
      perm: "arbitration",
    },
    {
      label: "مدیریت",
      icon: "users",
      children: [
        { href: "/admin/users", label: "کاربران", icon: "user", perm: "users" },
        {
          href: "/admin/staff",
          label: "کارمندان",
          icon: "badge",
          perm: "staff",
        },
        {
          href: "/admin/institutes",
          label: "موسسات",
          icon: "building",
          perm: "institutes",
        },
        {
          href: "/admin/orders",
          label: "سفارش‌ها",
          icon: "box",
          perm: "orders",
        },
      ],
    },
    {
      label: "مالی و خدمات",
      icon: "card",
      children: [
        {
          href: "/admin/payments",
          label: "مالی",
          icon: "wallet",
          perm: "finance",
        },
        {
          href: "/admin/deposit-cards",
          label: "کارت‌های واریز",
          icon: "card",
          perm: "deposit_cards",
        },
        {
          href: "/admin/rate-card",
          label: "نرخنامه",
          icon: "tag",
          perm: "services",
        },
      ],
    },
    {
      label: "محتوا و اطلاع‌رسانی",
      icon: "clip",
      perm: "content",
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
      perm: "chats",
      children: [
        { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
        { href: "/support", label: "پشتیبانی کاربران", icon: "headset" },
      ],
    },
    {
      href: "/admin/settings",
      label: "تنظیمات",
      icon: "gear",
      perm: "settings",
    },
  ],
};

/**
 * گروه‌هایی که «دسترسیِ» خودشان یک کلید مشخص نیست و از روی دسترسی
 * زیرمجموعه‌هایشان تصمیم می‌گیرند (حداقل یکی کافی است).
 */
const GROUP_ANY_OF: Record<string, string[]> = {
  people: ["users", "staff", "institutes", "orders"],
  money: ["finance", "deposit_cards", "services"],
  dispute: ["complaints", "arbitration"],
};

/**
 * زیرمجموعه‌های مجاز یک گروه.
 * آیتمی که دسترسی خودش را ندارد، دسترسی گروه را به ارث می‌برد؛
 * اگر گروه هم دسترسی نداشته باشد، آن آیتم برای کارمند همیشه باز است.
 */
function allowedKids(
  group: { perm?: string; children: Item[] },
  perms: Record<string, boolean>,
): Item[] {
  return group.children.filter((c) => {
    const need = c.perm ?? group.perm;
    return !need || !!perms[need];
  });
}

/** آیا کاربر این آیتم منو را می‌بیند؟ */
function visible(
  entry: Entry | undefined,
  perms: Record<string, boolean>,
): boolean {
  if (!entry) return false;
  if (!isGroup(entry)) return !entry.perm || !!perms[entry.perm];

  // گروه‌های any-of: با داشتن حداقل یکی از دسترسی‌ها باز می‌شوند
  const anyOf = entry.perm ? GROUP_ANY_OF[entry.perm] : undefined;
  if (anyOf && !anyOf.some((k) => perms[k])) return false;

  const kids = allowedKids(entry, perms);
  // گروهی که دسترسیِ صریح دارد و هیچ زیرمجموعه‌ای از آن باقی نمانده، پنهان است
  if (entry.perm && !kids.length) return false;
  return kids.length > 0;
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, token, logout, setUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [hydratedState, setHydratedState] = useState(false);
  useEffect(() => {
    const unsub = useAuth.persist.onFinishHydration(() =>
      setHydratedState(true),
    );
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
        if (u.status === "rejected") {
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
  useEffect(() => {
    if (!user || user.status !== "pending") return;
    if (user.role === "operator") {
      const allowed = ["/operator", "/profile", "/support-center"].some(
        (path) => pathname === path || pathname.startsWith(`${path}/`),
      );
      if (!allowed) router.replace("/operator");
      return;
    }
    if (pathname !== "/pending") router.replace("/pending");
  }, [user, pathname, router]);
  useEffect(() => {
    if (user?.status !== "pending" || user.role !== "operator") return;
    const timer = window.setInterval(() => {
      api
        .get<User>("/api/auth/me")
        .then(setUser)
        .catch(() => {});
    }, 30000);
    return () => window.clearInterval(timer);
  }, [user?.id, user?.role, user?.status, setUser]);
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);
  // منوی کارمند بر اساس دسترسی‌های خودش فیلتر می‌شود؛ مالک همه را می‌بیند.
  const nav = useMemo(() => {
    if (!user) return [] as Entry[];
    const all = NAV[user.role] ?? [];
    if (user.status === "pending" && user.role === "operator")
      return all.filter(
        (entry) =>
          !isGroup(entry) &&
          ["/operator", "/support-center"].includes(entry.href),
      );
    if (user.role !== "support") return all;
    const perms = (user.permissions ?? {}) as Record<string, boolean>;
    return all.filter((e) => visible(e, perms));
  }, [user]);
  if (!user)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="در حال آماده‌سازی فضای کار..." />
      </div>
    );
  const home = ROLE_HOME[user.role];
  const flat = nav.flatMap((entry) =>
    isGroup(entry)
      ? user.role === "support"
        ? allowedKids(
            entry,
            (user.permissions ?? {}) as Record<string, boolean>,
          )
        : entry.children
      : [entry],
  );
  const activeItem = flat
    .filter(
      (item) =>
        pathname === item.href ||
        (item.href !== home && pathname.startsWith(`${item.href}/`)),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  const title =
    pathname === "/profile"
      ? "پروفایل من"
      : pathname === "/app/new"
        ? "درخواست جدید"
        : pathname.startsWith("/app/orders/")
          ? "جزئیات سفارش"
          : (activeItem?.label ?? "فضای کار");
  const formPage = ["/profile", "/app/new", "/admin/settings"].includes(
    pathname,
  );
  const chatPage =
    pathname.startsWith("/app/orders/") ||
    ["/support-center", "/support", "/admin/chats"].includes(pathname);
  const orderChatPage = pathname.startsWith("/app/orders/");
  const customerPage = user.role === "customer";
  const compactWorkspacePage = [
    "/operator",
    "/operator/jobs",
    "/operator/wallet",
    "/operator/complaints",
    "/app",
    "/app/vault",
    "/app/complaints",
    "/app/wallet",
    "/support-center",
    "/profile",
  ].includes(pathname);
  const activeHref = activeItem?.href;
  const mobileQuickNav: Item[] | null =
    user.role === "customer"
      ? [
          { href: "/app", label: "درخواست‌ها", icon: "dashboard" },
          { href: "/app/vault", label: "بانک مدارک", icon: "archive" },
          { href: "/app/new", label: "درخواست جدید", icon: "plus" },
          { href: "/app/wallet", label: "کیف پول", icon: "wallet" },
        ]
      : user.role === "operator"
        ? user.status === "pending"
          ? [
              { href: "/operator", label: "داشبورد", icon: "dashboard" },
              { href: "/profile", label: "پروفایل", icon: "user" },
            ]
          : [
              { href: "/operator", label: "داشبورد", icon: "dashboard" },
              { href: "/operator/jobs", label: "کارهای من", icon: "box" },
              { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
              { href: "/operator/complaints", label: "شکایت", icon: "gavel" },
              { href: "/profile", label: "پروفایل", icon: "user" },
            ]
        : null;
  const quickNavItems =
    mobileQuickNav ??
    nav
      .slice(0, 3)
      .map((entry) => (isGroup(entry) ? entry.children[0] : entry));
  const renderNav = (surface: string) => (
    <nav aria-label="منوی اصلی" className="space-y-0.5">
      {nav.map((entry, index) => {
        if (!isGroup(entry))
          return (
            <Link
              key={entry.href}
              href={entry.href}
              className="sidebar-link"
              aria-current={activeHref === entry.href ? "page" : undefined}
              onClick={() => setDrawer(false)}
            >
              <Icon name={entry.icon} size={17} />
              <span>{entry.label}</span>
            </Link>
          );
        const expanded = !collapsedGroups.includes(entry.label);
        // زیرمجموعه‌های گروه هم باید با دسترسی کارمند فیلتر شوند
        const kids =
          user.role === "support"
            ? allowedKids(
                entry,
                (user.permissions ?? {}) as Record<string, boolean>,
              )
            : entry.children;
        return (
          <div key={entry.label}>
            <button
              type="button"
              className="sidebar-group"
              aria-expanded={expanded}
              aria-controls={`navigation-${surface}-${index}`}
              onClick={() =>
                setCollapsedGroups((prev) =>
                  prev.includes(entry.label)
                    ? prev.filter((label) => label !== entry.label)
                    : [...prev, entry.label],
                )
              }
            >
              <span>{entry.label}</span>
              <Icon
                name="down"
                size={12}
                className={`transition-transform ${expanded ? "" : "-rotate-90"}`}
              />
            </button>
            {expanded && (
              <div
                id={`navigation-${surface}-${index}`}
                className="space-y-0.5"
              >
                {kids.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="sidebar-link"
                    aria-current={activeHref === item.href ? "page" : undefined}
                    onClick={() => setDrawer(false)}
                  >
                    <Icon name={item.icon} size={17} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
  const avatar = user.avatarUrl ? (
    <Image
      src={fileUrl(user.avatarUrl)!}
      alt=""
      width={32}
      height={32}
      className="h-8 w-8 shrink-0 rounded-lg border border-line object-cover"
    />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel text-xs font-semibold text-muted">
      {(user.fullName || "آ").trim().charAt(0)}
    </span>
  );
  const signOut = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await api.del("/api/notifications/push-subscriptions", {
            endpoint: subscription.endpoint,
          });
          await subscription.unsubscribe();
        }
      }
    } catch {
      // خروج باید حتی در صورت خطای پاک‌کردن اعلان هم انجام شود.
    }
    logout();
    router.replace("/login");
  };
  const userCard = (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <Link
          href="/profile"
          className="flex min-w-0 flex-1 items-center gap-2.5"
          onClick={() => setDrawer(false)}
        >
          {avatar}
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold">
              {user.fullName || "حساب کاربری"}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              {ROLE_FA[user.role]}
            </div>
          </div>
        </Link>
        <ThemeToggle compact />
      </div>
      <div className="flex gap-1">
        <Link
          href="/profile"
          className="btn-quiet btn-sm flex-1"
          onClick={() => setDrawer(false)}
        >
          <Icon name="user" size={14} />
          پروفایل
        </Link>
        <button
          type="button"
          className="btn-quiet btn-sm flex-1"
          onClick={() => void signOut()}
        >
          <Icon name="logout" size={14} />
          خروج
        </button>
      </div>
    </div>
  );
  return (
    <div
      className={`workspace-shell flex min-h-screen ${orderChatPage ? "order-chat-shell" : ""}`}
    >
      <a
        href="#main-content"
        className="sr-only fixed right-4 top-4 z-[100] rounded-lg bg-panel p-3 focus:not-sr-only"
      >
        رفتن به محتوای اصلی
      </a>
      <RealtimeLayer />
      <ToastHost />
      <aside className="app-sidebar sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-l border-line lg:flex">
        <Link href={home} className="workspace-brand shrink-0">
          <Image
            src="/afagh-logo.png"
            alt=""
            width={30}
            height={30}
            className="rounded-lg"
          />
          <span>
            <strong>آفاق‌اپ</strong>
            <small>همراه کارهای اداری شما</small>
          </span>
        </Link>
        <div className="workspace-role">
          <span className="status-dot" />
          {ROLE_FA[user.role]}
          <Icon name="dashboard" size={15} />
        </div>
        <div className="nav-scroll min-h-0 flex-1 px-3 pb-5">
          <span className="workspace-nav-label">فضای کار شما</span>
          {renderNav("desktop")}
          <div className="workspace-sidebar-help">
            <Icon name="headset" size={23} />
            <strong>جایی از مسیر نیاز به کمک دارید؟</strong>
            <p>پیام بگذارید تا موضوع را با هم پیگیری کنیم.</p>
            <Link href="/support-center">
              گفتگو با پشتیبانی
              <Icon name="arrow" size={15} />
            </Link>
          </div>
        </div>
        <div className="workspace-account">{userCard}</div>
      </aside>
      <div
        className={`flex min-w-0 flex-1 flex-col ${orderChatPage ? "order-chat-workspace" : ""}`}
      >
        <header className="appbar sm:px-6 lg:px-8">
          {!mobileQuickNav && (
            <button
              type="button"
              className="btn-quiet btn-icon lg:hidden"
              aria-label="باز کردن منو"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Icon name="menu" size={20} />
            </button>
          )}
          <nav className="breadcrumb" aria-label="مسیر صفحه">
            <Link href={home} className="hidden hover:text-ink sm:block">
              {ROLE_FA[user.role]}
            </Link>
            <Icon name="forward" size={12} className="hidden sm:block" />
            <span className="truncate font-medium text-ink" aria-current="page">
              {title}
            </span>
          </nav>
          <span className="workspace-header-indicator hidden xl:flex">
            <span className="status-dot" />
            فضای کار آفاق
          </span>
          <div className="mr-auto flex items-center gap-2">
            <BrowserAppControls />
            <Link href="/" className="btn-quiet btn-sm hidden sm:inline-flex">
              <Icon name="arrow" size={14} />
              وب‌سایت
            </Link>
            {user.role === "customer" && (
              <Link href="/app/new" className="btn-primary btn-sm">
                <Icon name="plus" size={14} />
                درخواست جدید
              </Link>
            )}
            <Link href="/profile" aria-label="پروفایل من" className="lg:hidden">
              {avatar}
            </Link>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className={`min-w-0 flex-1 focus:outline-none ${orderChatPage ? "order-chat-main" : compactWorkspacePage ? "compact-page-main pb-24 lg:pb-8" : "pb-24 lg:pb-8"}`}
        >
          <div
            className={
              orderChatPage
                ? "order-chat-main-content flex min-h-0 w-full flex-1 flex-col overflow-hidden"
                : compactWorkspacePage
                  ? "compact-page-content mx-auto flex w-full min-w-0 flex-col gap-4 px-2 py-2"
                  : customerPage
                    ? `workspace-customer-content mx-auto w-full space-y-6 ${chatPage ? "max-w-none px-2 py-2" : `px-2 py-2 ${formPage ? "max-w-6xl" : "max-w-shell"}`}`
                    : `mx-auto w-full space-y-6 ${chatPage ? "max-w-none px-3 py-3 sm:px-4 lg:px-5 lg:py-4" : `px-4 py-6 sm:px-6 lg:px-8 lg:py-8 ${formPage ? "max-w-4xl" : "max-w-shell"}`}`
            }
          >
            <AnnouncementBanner />
            {user.status === "pending" && user.role === "operator" && (
              <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 text-warn">
                <Icon name="clock" size={18} className="mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-bold">
                    درخواست اپراتوری در انتظار بررسی مالک است
                  </p>
                  <p className="text-xs leading-6">
                    تا تأیید مدارک نمی‌توانید آنلاین شوید یا کاری بگیرید. در این
                    مدت می‌توانید پروفایل را تکمیل کنید و با پشتیبانی گفتگو
                    کنید.
                  </p>
                </div>
              </div>
            )}
            {user.profileComplete === false &&
              ["customer", "operator", "institute_manager"].includes(
                user.role,
              ) && (
                <Link
                  href="/profile"
                  className="flex items-start gap-2.5 rounded-lg border border-warn/20 bg-warn/5 p-3.5 text-xs leading-6 text-warn"
                >
                  <Icon name="alert" size={16} className="mt-1" />
                  <span>
                    برای شروع کار، نام و کد ملی{" "}
                    {user.role === "customer" ? "" : "و شبا "}را در پروفایل
                    تکمیل کنید.
                    <span className="mr-2 font-semibold underline underline-offset-4">
                      تکمیل پروفایل
                    </span>
                  </span>
                </Link>
              )}
            {children}
          </div>
        </main>
      </div>
      {(!mobileQuickNav || customerPage) && (
        <Dialog
          open={drawer}
          onClose={() => setDrawer(false)}
          drawer
          title="آفاق‌اپ · فضای کار"
        >
          <div className="app-sidebar nav-scroll min-h-0 flex-1 px-3 py-4">
            {renderNav("mobile")}
          </div>
          <div className="border-t border-line p-4">{userCard}</div>
        </Dialog>
      )}
      <nav className="tabbar lg:hidden" aria-label="دسترسی سریع">
        {quickNavItems.map((item) => {
          const isCurrent =
            activeHref === item.href ||
            (item.href === "/app/new" && pathname === "/app/new") ||
            (item.href === "/profile" && pathname === "/profile");
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`tap flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium ${isCurrent ? "text-accent" : "text-muted"}`}
            >
              <Icon name={item.icon} size={19} />
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          );
        })}
        {(!mobileQuickNav || customerPage) && (
          <button
            type="button"
            onClick={() => setDrawer(true)}
            className="tap flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium text-muted"
            aria-label="باز کردن همه بخش‌ها"
            aria-expanded={drawer}
          >
            <Icon name="menu" size={19} />
            <span>بیشتر</span>
          </button>
        )}
      </nav>
    </div>
  );
}
