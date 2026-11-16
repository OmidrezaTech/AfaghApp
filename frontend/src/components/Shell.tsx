"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/store";
import { api } from "@/lib/api";
import RealtimeLayer from "@/components/RealtimeLayer";
import ToastHost from "@/components/ToastHost";
import ThemeToggle from "@/components/ThemeToggle";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import BrowserAppControls from "@/components/BrowserAppControls";
import {
  ROLE_HOME,
  ROLE_FA,
  workspaceNavigation,
  flattenNavigation,
} from "@/lib/workspaceNavigation";
import type { Item } from "@/lib/workspaceNavigation";
import BottomNav, { type DockItem } from "@/components/BottomNav";
import { Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import {
  WorkspaceHeaderContext,
  type WorkspaceHeaderOptions,
} from "@/components/WorkspaceHeader";
import { workspaceHeaderRoute } from "@/lib/workspaceHeader";
import type { User } from "@/lib/types";

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, token, logout, setUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [hydratedState, setHydratedState] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerDetail, setHeaderDetail] = useState<{
    owner: string;
    pathname: string;
    options: WorkspaceHeaderOptions;
  } | null>(null);
  const registerHeader = useCallback(
    (owner: string, options: WorkspaceHeaderOptions) => {
      setHeaderDetail({ owner, pathname, options });
      return () =>
        setHeaderDetail((current) =>
          current?.owner === owner ? null : current,
        );
    },
    [pathname],
  );
  const headerContext = useMemo(
    () => ({ register: registerHeader }),
    [registerHeader],
  );
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia(
      "(min-width: 1200px) and (hover: hover) and (pointer: fine)",
    );
    const close = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    close();
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [menuOpen]);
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
  const nav = useMemo(() => workspaceNavigation(user), [user]);
  if (!user)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="در حال آماده‌سازی فضای کار..." />
      </div>
    );
  const home = ROLE_HOME[user.role];
  const flat = flattenNavigation(nav);
  const activeItem = flat
    .filter(
      (item) =>
        pathname === item.href ||
        (item.href !== home && pathname.startsWith(`${item.href}/`)),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  const title = pathname.startsWith("/app/wallet/charge")
    ? "شارژ کیف پول"
    : pathname === "/profile"
      ? "پروفایل من"
      : pathname === "/app/new"
        ? "درخواست جدید"
        : pathname.startsWith("/app/orders/")
          ? "جزئیات سفارش"
          : (activeItem?.label ?? "فضای کار");
  const routeHeader = workspaceHeaderRoute(pathname, title);
  const detail =
    headerDetail?.pathname === pathname ? headerDetail.options : null;
  const headerTitle = detail?.title || routeHeader.title;
  const backHref = detail?.backHref || routeHeader.backHref;
  const backLabel = detail?.backLabel || routeHeader.backLabel || "بازگشت";
  const formPage = ["/profile", "/app/new", "/admin/settings"].includes(
    pathname,
  );
  const orderChatPage = pathname.startsWith("/app/orders/");
  const customerPage = user.role === "customer";
  const staffPage = user.role === "admin" || user.role === "support";
  const roleLabel =
    user.role === "operator" && user.instituteId
      ? "اپراتور مؤسسه"
      : ROLE_FA[user.role];
  const activeHref =
    pathname === "/profile" || pathname === "/app/new"
      ? pathname
      : orderChatPage
        ? customerPage
          ? "/app"
          : staffPage
            ? flat.some((item) => item.href === "/admin/orders")
              ? "/admin/orders"
              : "/admin/chats"
            : "/operator/jobs"
        : activeItem?.href;
  const preferred =
    user.role === "customer"
      ? [
          { href: "/app", label: "داشبورد", icon: "dashboard" },
          { href: "/app/vault", label: "مدارک", icon: "archive" },
          { href: "/app/new", label: "درخواست", icon: "plus" },
          { href: "/app/wallet", label: "کیف پول", icon: "wallet" },
        ]
      : user.role === "operator"
        ? user.status === "pending"
          ? [
              { href: "/operator", label: "داشبورد", icon: "dashboard" },
              { href: "/profile", label: "پروفایل", icon: "user" },
              { href: "/support-center", label: "پشتیبانی", icon: "headset" },
            ]
          : [
              { href: "/operator", label: "داشبورد", icon: "dashboard" },
              { href: "/operator/jobs", label: "گفتگوها", icon: "chat" },
              { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
              { href: "/profile", label: "پروفایل", icon: "user" },
            ]
        : user.role === "institute_manager"
          ? [
              { href: "/institute", label: "داشبورد", icon: "dashboard" },
              { href: "/operator", label: "دریافت کار", icon: "briefcase" },
              { href: "/institute/team", label: "تیم من", icon: "users" },
              { href: "/operator/jobs", label: "گفتگوها", icon: "chat" },
            ]
          : ["/admin", "/admin/users", "/admin/orders", "/admin/payments"]
              .map((href) => flat.find((item) => item.href === href))
              .filter((item): item is Item => !!item);
  const primary = [
    ...preferred,
    ...flat.filter(
      (item) => !preferred.some((entry) => entry.href === item.href),
    ),
  ]
    .filter((item) => item.href !== "/profile")
    .slice(0, 4);
  const quickNavItems: DockItem[] = [
    ...primary.map((item) => ({
      ...item,
      active: activeHref === item.href || pathname === item.href,
    })),
    {
      href: "/profile",
      label: "پروفایل من",
      icon: "user",
      active: pathname === "/profile",
    },
  ];
  const signOut = () => {
    logout();
    router.replace("/login");
  };
  const sidebar = (compact = false) => (
    <WorkspaceSidebar
      user={user}
      entries={nav}
      home={home}
      activeHref={activeHref}
      roleLabel={roleLabel}
      onNavigate={compact ? () => setMenuOpen(false) : undefined}
      onLogout={signOut}
    />
  );
  return (
    <WorkspaceHeaderContext.Provider value={headerContext}>
      <div
        className={`workspace-shell dock-workspace adaptive-workspace ${staffPage ? "is-staff-workspace" : ""}`}
      >
        <a
          href="#main-content"
          className="sr-only fixed right-4 top-4 z-[100] rounded-lg bg-panel p-3 focus:not-sr-only"
        >
          رفتن به محتوای اصلی
        </a>
        <RealtimeLayer />
        <ToastHost />
        <aside className="workspace-sidebar" aria-label="ناوبری پنل">
          {sidebar()}
        </aside>
        <div className="workspace-frame">
          <header className="appbar workspace-topbar">
            {(detail?.onBack || backHref) &&
              (detail?.onBack ? (
                <button
                  type="button"
                  className="workspace-header-back btn-quiet btn-icon"
                  onClick={detail.onBack}
                  aria-label={backLabel}
                >
                  <Icon name="back" size={23} />
                </button>
              ) : (
                <Link
                  href={backHref!}
                  scroll={false}
                  className="workspace-header-back btn-quiet btn-icon"
                  aria-label={backLabel}
                >
                  <Icon name="back" size={23} />
                </Link>
              ))}
            {staffPage && (
              <button
                type="button"
                className="workspace-menu-trigger btn-quiet btn-icon"
                aria-label="باز کردن منوی پنل"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="menu" size={22} />
              </button>
            )}
            <div className="workspace-header-identity">
              <Link
                href={home}
                className="workspace-header-logo"
                aria-label="آفاق‌اپ، فضای کار"
              >
                <Image src="/afagh-logo.png" alt="" width={40} height={40} />
              </Link>
              <span>
                <Link href={home} className="workspace-header-name">
                  آفاق‌اپ
                </Link>
                <h1 className="workspace-header-title">{headerTitle}</h1>
              </span>
            </div>
            <div className="workspace-topbar-actions">
              <BrowserAppControls />
              <Link
                href="/"
                className="btn-quiet btn-sm workspace-website-link"
              >
                <Icon name="arrow" size={15} />
                وب‌سایت
              </Link>
              <ThemeToggle compact />
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="workspace-main focus:outline-none"
          >
            <div
              className={`workspace-page-content ${customerPage ? "is-customer-page" : ""} ${formPage ? "is-form-page" : ""}`}
            >
              <AnnouncementBanner />
              {user.status === "pending" && user.role === "operator" && (
                <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 text-warn">
                  <Icon name="clock" size={18} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">
                      درخواست اپراتوری در انتظار بررسی مالک است
                    </p>
                    <p className="mt-1 text-xs leading-6">
                      تا تأیید مدارک نمی‌توانید آنلاین شوید یا کاری بگیرید. در
                      این مدت می‌توانید پروفایل را تکمیل کنید و با پشتیبانی
                      گفتگو کنید.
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
                    className="profile-completion-banner flex items-start gap-2.5 rounded-lg border border-warn/20 bg-warn/5 p-3.5 text-xs leading-6 text-warn"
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
        {!staffPage && <BottomNav items={quickNavItems} />}
        {staffPage && (
          <Dialog
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            title="منوی مدیریت"
            side
            className="workspace-menu-drawer"
          >
            {sidebar(true)}
          </Dialog>
        )}
      </div>
    </WorkspaceHeaderContext.Provider>
  );
}
