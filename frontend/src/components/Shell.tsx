"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/store";
import { api, fileUrl } from "@/lib/api";
import RealtimeLayer from "@/components/RealtimeLayer";
import ToastHost from "@/components/ToastHost";
import ThemeToggle from "@/components/ThemeToggle";
import Icon from "@/components/Icon";
import type { Role, User } from "@/lib/types";

const ROLE_HOME: Record<Role, string> = {
  customer: "/app",
  operator: "/operator",
  institute_manager: "/institute",
  support: "/support",
  admin: "/admin",
};

const NAV: Record<Role, { href: string; label: string; icon: string }[]> = {
  // مشتری: فقط کار جدید، گفتگوها، کیف پول و پشتیبانی
  customer: [
    { href: "/app", label: "گفتگوها", icon: "chat" },
    { href: "/app/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  operator: [
    { href: "/operator", label: "خانه", icon: "home" },
    { href: "/operator/jobs", label: "کارهای من", icon: "box" },
    { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  institute_manager: [
    { href: "/institute", label: "خانه", icon: "home" },
    { href: "/operator", label: "دریافت کار", icon: "online" },
    { href: "/institute/team", label: "مدیریت موسسه من", icon: "users" },
    { href: "/operator/jobs", label: "کارهای من", icon: "box" },
    { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  support: [
    { href: "/support", label: "گفتگوها", icon: "headset" },
    { href: "/support/complaints", label: "شکایات", icon: "badge" },
  ],
  admin: [
    { href: "/admin", label: "داشبورد", icon: "dashboard" },
    { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
    { href: "/admin/users", label: "کاربران", icon: "users" },
    { href: "/admin/staff", label: "کارمندان", icon: "badge" },
    { href: "/admin/institutes", label: "موسسات", icon: "badge" },
    { href: "/admin/orders", label: "سفارش‌ها", icon: "box" },
    { href: "/admin/payments", label: "مالی", icon: "card" },
    { href: "/admin/rate-card", label: "نرخنامه", icon: "tag" },
    { href: "/support", label: "پشتیبانی", icon: "headset" },
    { href: "/admin/settings", label: "تنظیمات", icon: "gear" },
  ],
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, token, logout, setUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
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

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-brand" />
      </div>
    );
  }

  const nav = NAV[user.role] ?? [];
  const home = ROLE_HOME[user.role];

  return (
    <div className="flex min-h-screen">
      {/* لایه real-time سراسری + توست‌ها */}
      <RealtimeLayer />
      <ToastHost />

      {/* Sidebar - desktop */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-l border-line p-4 md:flex">
        <Link href={home} className="mb-6 flex items-center gap-2 px-2">
          <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={36} height={36} className="rounded-lg" />
          <span className="text-lg font-black">آفاق‌اپ</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors hover:bg-ink/10 ${
                pathname === n.href ? "bg-ink/10 font-bold" : "text-muted"
              }`}
            >
              <Icon name={n.icon} size={20} className={pathname === n.href ? "text-brand" : ""} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-2 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              {user.avatarUrl ? (
                <Image
                  src={fileUrl(user.avatarUrl)!}
                  alt="عکس پروفایل"
                  width={34}
                  height={34}
                  className="h-[34px] w-[34px] shrink-0 rounded-full border border-line object-cover"
                />
              ) : (
                <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-line bg-panel text-muted">
                  <Icon name="user" size={16} />
                </span>
              )}
              <div className="min-w-0">
                <div className="truncate font-bold">{user.fullName}</div>
                <div className="text-xs text-muted" dir="ltr">{user.phone}</div>
              </div>
            </div>
            <ThemeToggle compact />
          </div>
          <Link
            href="/profile"
            className={`btn-ghost mb-2 w-full ${pathname === "/profile" ? "!border-brand text-brand" : ""}`}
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
      </aside>

      {/* Main */}
      <main className="min-w-0 flex-1 pb-20 md:pb-0">
        {/* Mobile header */}
        <header className="bar sticky top-0 z-20 flex items-center gap-2 border-b border-line px-4 py-3 md:hidden">
          <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={28} height={28} className="rounded-md" />
          <span className="font-black">آفاق‌اپ</span>
          {user.avatarUrl ? (
            <Image
              src={fileUrl(user.avatarUrl)!}
              alt="عکس پروفایل"
              width={24}
              height={24}
              className="mr-auto h-6 w-6 rounded-full border border-line object-cover"
            />
          ) : (
            <span className="mr-auto" />
          )}
          <span className="text-xs text-muted">{user.fullName}</span>
          <ThemeToggle compact />
          <Link href="/profile" className="text-muted"><Icon name="user" size={20} /></Link>
          <button
            className="text-xs text-brand"
            onClick={() => {
              logout();
              router.replace("/login");
            }}
          >
            خروج
          </button>
        </header>
        <div className="mx-auto max-w-3xl p-4">
          {user.profileComplete === false &&
            (user.role === "customer" || user.role === "operator" || user.role === "institute_manager") && (
              <Link
                href="/profile"
                className="mb-4 block rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs font-bold leading-5 text-warn"
              >
                ⚠️ پروفایل شما کامل نیست — برای شروع کار، نام و کد ملی (و شبا برای اپراتورها) را از پروفایل تکمیل کنید.
              </Link>
            )}
          {children}
        </div>
      </main>

      {/* Bottom nav - mobile */}
      <nav className="bar fixed inset-x-0 bottom-0 z-20 flex border-t border-line md:hidden">
        {nav.slice(0, 4).map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${
              pathname === n.href ? "text-brand" : "text-muted"
            }`}
          >
            <Icon name={n.icon} size={22} />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
