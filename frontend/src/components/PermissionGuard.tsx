"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/store";
import type { User } from "@/lib/types";

/**
 * مسیرهایی که هر کدام به یک دسترسی نگاشت می‌شوند.
 * منوی کناری فقط آیتم‌های مجاز را نشان می‌دهد، اما کارمند می‌تواند آدرس را
 * دستی تایپ کند؛ این نگهبان همان سطح دسترسی را روی خود صفحه هم اعمال می‌کند.
 */
const ROUTE_PERM: { prefix: string; perm: string; label: string }[] = [
  { prefix: "/admin/arbitration", perm: "arbitration", label: "بازرسی و داوری" },
  { prefix: "/admin/users", perm: "users", label: "کاربران" },
  { prefix: "/admin/staff", perm: "staff", label: "کارمندان" },
  { prefix: "/admin/institutes", perm: "institutes", label: "موسسات" },
  { prefix: "/admin/orders", perm: "orders", label: "سفارش‌ها" },
  { prefix: "/admin/payments", perm: "finance", label: "مالی" },
  { prefix: "/admin/deposit-cards", perm: "deposit_cards", label: "کارت‌های واریز" },
  { prefix: "/admin/rate-card", perm: "services", label: "نرخنامه" },
  { prefix: "/admin/blog", perm: "content", label: "محتوا" },
  { prefix: "/admin/announcements", perm: "content", label: "اطلاعیه‌ها" },
  { prefix: "/admin/chats", perm: "chats", label: "گفتگوها" },
  { prefix: "/admin/settings", perm: "settings", label: "تنظیمات" },
  { prefix: "/support/complaints", perm: "complaints", label: "شکایات" },
  { prefix: "/support", perm: "chats", label: "پشتیبانی" },
  { prefix: "/admin", perm: "dashboard", label: "داشبورد" },
];

export function permForPath(pathname: string) {
  // بلندترین پیشوند اول بررسی می‌شود تا /admin/users با /admin اشتباه گرفته نشود
  const sorted = [...ROUTE_PERM].sort(
    (a, b) => b.prefix.length - a.prefix.length,
  );
  return sorted.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`),
  );
}

/** آیا کارمند دسترسی فعالی دارد؟ */
function hasAnyPermission(user: User | null) {
  return Object.values(user?.permissions ?? {}).some(Boolean);
}

/** دسترسی کاربر را روی مسیر فعلی اعمال می‌کند و در نبودش به خانه می‌فرستد. */
export default function PermissionGuard({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isStaff = user?.role === "support";
  const noAccessAtAll = isStaff && user && !hasAnyPermission(user);

  useEffect(() => {
    if (!user || user.role === "admin") return;
    if (noAccessAtAll) {
      // کارمندی که هنوز هیچ دسترسی نگرفته، به صفحه خوش‌آمد خودش می‌رود
      router.replace("/admin");
      return;
    }
    const need = permForPath(pathname);
    if (!need) return;
    const perms = (user.permissions ?? {}) as Record<string, boolean>;
    if (!perms[need.perm]) {
      // به اولین بخش مجاز خودش هدایت می‌شود، نه صفحه اصلی سایت
      router.replace(firstAllowedPath(user));
    }
  }, [user, pathname, router, noAccessAtAll]);

  if (!user) return <>{children}</>;

  if (noAccessAtAll) {
    return (
      <EmptyAccess
        title="هنوز دسترسی‌ای به شما داده نشده"
        hint="حساب شما ساخته شده اما هنوز هیچ بخشی برایتان فعال نشده است. از مالک سیستم بخواهید در بخش «کارمندان» دسترسی‌های لازم را به شما بدهد."
      />
    );
  }

  if (isStaff) {
    const need = permForPath(pathname);
    if (need) {
      const perms = (user.permissions ?? {}) as Record<string, boolean>;
      if (!perms[need.perm]) {
        return (
          <EmptyAccess
            title={`دسترسی «${need.label}» برای شما فعال نیست`}
            hint="این بخش جزو دسترسی‌های شما نیست. اگر فکر می‌کنید باید آن را ببینید، از مالک سیستم بخواهید در بخش «کارمندان» این دسترسی را به شما بدهد."
          />
        );
      }
    }
  }

  return <>{children}</>;
}

function EmptyAccess({ title, hint }: { title: string; hint: string }) {
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 p-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/5 text-xl">
        🔒
      </span>
      <p className="text-sm font-bold">{title}</p>
      <p className="max-w-sm text-xs leading-6 text-muted">{hint}</p>
      <button
        className="btn-ghost mt-1 text-xs"
        onClick={() => router.push("/admin")}
      >
        رفتن به پنل
      </button>
    </div>
  );
}

/** مسیر اولین بخشی که کارمند به آن دسترسی دارد. */
export function firstAllowedPath(user: User | null) {
  const perms = (user?.permissions ?? {}) as Record<string, boolean>;
  for (const r of ROUTE_PERM) {
    if (perms[r.perm]) return r.prefix;
  }
  return "/admin";
}