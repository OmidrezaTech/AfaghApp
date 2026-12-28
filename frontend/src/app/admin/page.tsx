"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { permForPath } from "@/components/PermissionGuard";
import {
  DashboardSkeleton,
  ErrorState,
  PageHeader,
  StatCard,
} from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";
import { money } from "@/lib/types";

interface Dash {
  users: {
    total: number;
    customers: number;
    operators: number;
    institutes: number;
    onlineOperators: number;
    activeOperators: number;
  };
  orders: { active: number; completed: number };
  money: { escrow: number; commission: number; pendingSettlements: number };
  alerts: {
    openTickets: number;
    openComplaints: number;
    pendingReceipts: number;
    pendingCharges?: number;
  };
}

export default function AdminDashboard() {
  const user = useAuth((state) => state.user);
  const canVisit = (path: string) => user?.role === "admin" || (user?.role === "support" && !!user.permissions?.[permForPath(path)?.perm ?? ""]);
  const [d, setD] = useState<Dash | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    api
      .get<Dash>("/api/admin/dashboard")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
    // real-time: هر رخداد staff → داشبورد بدون لود تازه شود
    const onRefresh = () => load();
    window.addEventListener("afagh:staff:refresh", onRefresh);
    window.addEventListener("afagh:order:status", onRefresh);
    window.addEventListener("afagh:presence", onRefresh);
    return () => {
      window.removeEventListener("afagh:staff:refresh", onRefresh);
      window.removeEventListener("afagh:order:status", onRefresh);
      window.removeEventListener("afagh:presence", onRefresh);
    };
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!d) return <DashboardSkeleton />;
  const tasks = [
    {
      count: d.alerts.pendingCharges ?? 0,
      label: "درخواست شارژ کیف پول",
      href: "/admin/payments",
      icon: "wallet",
    },
    {
      count: d.alerts.pendingReceipts,
      label: "رسید واریز منتظر تأیید",
      href: "/admin/payments",
      icon: "card",
    },
    {
      count: d.alerts.openComplaints,
      label: "شکایت باز",
      href: "/support/complaints",
      icon: "gavel",
    },
    {
      count: d.alerts.openTickets,
      label: "گفتگوی بی‌پاسخ",
      href: "/support",
      icon: "headset",
    },
  ].filter((task) => canVisit(task.href)).sort((a, b) => b.count - a.count);
  const totalOrders = d.orders.active + d.orders.completed;
  return (
    <div className="admin-dashboard space-y-7">
      <PageHeader
        title="نمای کلی"
        description="وضعیت سفارش‌ها، گردش مالی و مواردی که به بررسی شما نیاز دارند."
        actions={
          canVisit("/admin/orders") ? <Link href="/admin/orders" className="btn-ghost btn-sm">
            <Icon name="box" size={15} /> همه سفارش‌ها
          </Link> : undefined
        }
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-5">
        <StatCard
          label="اپراتور آنلاین"
          value={d.users.onlineOperators.toLocaleString("fa-IR")}
          icon="online"
          hint={`از ${d.users.activeOperators.toLocaleString("fa-IR")} اپراتور فعال`}
        />
        <StatCard
          label="سفارش‌های فعال"
          value={d.orders.active.toLocaleString("fa-IR")}
          icon="box"
          hint="در جریان انجام و تحویل"
        />
        <StatCard
          label="سفارش‌های تکمیل‌شده"
          value={d.orders.completed.toLocaleString("fa-IR")}
          icon="check"
          hint="تأیید نهایی توسط مشتری"
        />
        <StatCard
          label="موجودی صندوق امانی"
          value={
            <span className="text-lg sm:text-xl">{money(d.money.escrow)}</span>
          }
          icon="lock"
          hint="مبالغ محفوظ تا تأیید سفارش"
        />
        <StatCard
          label="درآمد کمیسیون"
          value={
            <span className="text-lg sm:text-xl">
              {money(d.money.commission)}
            </span>
          }
          icon="card"
          hint="سهم پلتفرم از خدمات"
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="card !p-0">
          <div className="section-header !mb-0 border-b border-line px-5 py-4">
            <h2 className="section-title">نیازمند بررسی</h2>
            <span className="badge bg-panel2 text-muted">
              {tasks
                .reduce((sum, item) => sum + item.count, 0)
                .toLocaleString("fa-IR")}{" "}
              مورد
            </span>
          </div>
          <div className="divide-y divide-line/70">
            {tasks.length === 0 && <p className="p-5 text-sm text-muted">در محدوده دسترسی شما اقدامی برای بررسی نمایش داده نمی‌شود.</p>}
            {tasks.map((task) => (
              <Link
                key={task.label}
                href={task.href}
                className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-panel2/60"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted">
                  <Icon name={task.icon} size={16} />
                </span>
                <span className="flex-1 text-xs font-medium">{task.label}</span>
                <span
                  className={`min-w-7 rounded-md px-2 py-0.5 text-center text-xs ${task.count ? "bg-warn/10 text-warn" : "bg-panel2 text-muted"}`}
                >
                  {task.count.toLocaleString("fa-IR")}
                </span>
                <Icon name="forward" size={14} className="text-muted" />
              </Link>
            ))}
          </div>
        </section>
        <section className="card !p-5">
          <div className="section-header">
            <h2 className="section-title">وضعیت عملیات</h2>
            <Icon name="gauge" size={18} className="text-muted" />
          </div>
          <div className="admin-operations-summary">
            <div
              className="admin-operations-donut"
              role="img"
              aria-label={`${d.orders.completed.toLocaleString("fa-IR")} سفارش تکمیل‌شده و ${d.orders.active.toLocaleString("fa-IR")} سفارش فعال`}
              style={{
                background: `conic-gradient(rgb(var(--accent-rgb)) ${totalOrders ? (d.orders.completed / totalOrders) * 100 : 0}%, rgb(var(--mint-rgb)) 0)`,
              }}
            >
              <span>
                <strong>{totalOrders.toLocaleString("fa-IR")}</strong>
                <small>سفارش</small>
              </span>
            </div>
            <div className="admin-operations-key">
              <span>
                <i className="is-completed" />
                تکمیل‌شده
                <strong>{d.orders.completed.toLocaleString("fa-IR")}</strong>
              </span>
              <span>
                <i />
                در جریان
                <strong>{d.orders.active.toLocaleString("fa-IR")}</strong>
              </span>
              <p>
                {totalOrders
                  ? Math.round(
                      (d.orders.completed / totalOrders) * 100,
                    ).toLocaleString("fa-IR")
                  : "۰"}
                ٪ از سفارش‌ها تکمیل شده‌اند
              </p>
            </div>
          </div>
          <div className="mt-8 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted">مبلغ در انتظار تسویه</span>
              <span className="font-medium">
                {money(d.money.pendingSettlements)}
              </span>
            </div>
            <Link
              href="/admin/payments"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-accent"
            >
              بررسی تسویه‌ها
              <Icon name="forward" size={13} />
            </Link>
          </div>
        </section>
      </div>
      <section>
        <div className="section-header">
          <h2 className="section-title">جامعه آفاق</h2>
          <Link
            href="/admin/users"
            className="text-xs text-muted hover:text-accent"
          >
            مدیریت کاربران
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="کل کاربران"
            value={d.users.total.toLocaleString("fa-IR")}
            icon="users"
          />
          <StatCard
            label="مشتریان"
            value={d.users.customers.toLocaleString("fa-IR")}
            icon="user"
          />
          <StatCard
            label="اپراتورها"
            value={d.users.operators.toLocaleString("fa-IR")}
            icon="briefcase"
          />
          <StatCard
            label="مؤسسات"
            value={d.users.institutes.toLocaleString("fa-IR")}
            icon="building"
          />
        </div>
      </section>
    </div>
  );
}
