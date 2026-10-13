"use client";

import type { ReactNode } from "react";
import { ORDER_STATUS_FA, ORDER_STEPS } from "@/lib/types";
import Icon from "@/components/Icon";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    created: "bg-accent/10 text-accent",
    accepted: "bg-accent/10 text-accent",
    invoiced: "bg-warn/10 text-warn",
    paid: "bg-success/10 text-success",
    in_progress: "bg-accent/10 text-accent",
    delivered: "bg-warn/10 text-warn",
    completed: "bg-success/10 text-success",
    disputed: "bg-danger/10 text-danger",
    cancelled: "bg-muted/10 text-muted",
    pending: "bg-warn/10 text-warn",
    active: "bg-success/10 text-success",
    suspended: "bg-danger/10 text-danger",
    rejected: "bg-danger/10 text-danger",
    open: "bg-accent/10 text-accent",
    answered: "bg-success/10 text-success",
    closed: "bg-muted/10 text-muted",
    approved: "bg-success/10 text-success",
    resolved: "bg-success/10 text-success",
    under_review: "bg-warn/10 text-warn",
  };
  const label = ORDER_STATUS_FA[status] ?? statusFa(status);
  return (
    <span className={`badge ${map[status] ?? "bg-panel2 text-muted"}`}>
      <span className="status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function statusFa(s: string): string {
  const m: Record<string, string> = {
    open: "باز",
    answered: "پاسخ داده شد",
    closed: "بسته",
    paid: "پرداخت شد",
    rejected: "رد شد",
    pending: "در انتظار",
    approved: "تایید شد",
    active: "فعال",
    suspended: "تعلیق شده",
    resolved: "حل شد",
    under_review: "در بررسی",
    // لغو سفارش «لغو شد» است؛ ابطال درخواست شارژ توسط خود کاربر «ابطال‌شده»
    charge_cancelled: "ابطال‌شده",
  };
  return m[s] ?? s;
}

export function Stars({
  value,
  size = "text-base",
}: {
  value: number;
  size?: string;
}) {
  const full = Math.max(0, Math.min(5, Math.round(value || 0)));
  return (
    <span
      className={`${size} text-warn`}
      dir="ltr"
      title={String(value)}
      aria-label={`امتیاز ${value || 0} از ۵`}
    >
      {"★".repeat(full)}
      <span className="text-line">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function OrderSteps({ status }: { status: string }) {
  const idx = ORDER_STEPS.indexOf(status);
  return (
    <ol
      className="flex items-center gap-1 overflow-x-auto py-2"
      aria-label="مراحل سفارش"
    >
      {ORDER_STEPS.map((s, i) => (
        <li
          key={s}
          className="flex min-w-fit items-center gap-1"
          aria-current={i === idx ? "step" : undefined}
        >
          <div
            className={`flex h-6 items-center rounded-full px-2 text-[11px] font-bold ${
              i <= idx
                ? "bg-accent/10 text-accent border border-accent/15"
                : "bg-panel text-muted border border-line"
            }`}
          >
            {ORDER_STATUS_FA[s]}
          </div>
          {i < ORDER_STEPS.length - 1 && (
            <div className={`h-0.5 w-4 ${i < idx ? "bg-brand" : "bg-line"}`} />
          )}
        </li>
      ))}
    </ol>
  );
}

export function Empty({
  text,
  title,
  icon = "archive",
  action,
}: {
  text: string;
  title?: string;
  icon?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={21} />
      </span>
      {title && <h3 className="text-sm font-semibold">{title}</h3>}
      <p className="max-w-md text-sm leading-7 text-muted">{text}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "در حال بارگذاری..." }: { label?: string }) {
  return (
    <div
      className="flex min-h-[160px] flex-col items-center justify-center gap-3 p-8 text-muted"
      role="status"
      aria-live="polite"
    >
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent"
        aria-hidden="true"
      />
      <span className="text-xs">{label}</span>
    </div>
  );
}

export function Alert({
  children,
  tone = "danger",
}: {
  children: React.ReactNode;
  tone?: "danger" | "success" | "warn" | "info";
}) {
  const cls = {
    danger: "border-danger/20 text-danger bg-danger/5",
    success: "border-success/20 text-success bg-success/5",
    warn: "border-warn/20 text-warn bg-warn/5",
    info: "border-accent/20 text-accent bg-accent/5",
  }[tone];
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs leading-6 ${cls}`}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon
        name={tone === "success" ? "check" : tone === "info" ? "info" : "alert"}
        size={16}
        className="mt-1"
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  );
}

export function StatCard({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: ReactNode;
  icon?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="stat-label">
        <span>{label}</span>
        {icon && <Icon name={icon} size={17} />}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function DashboardSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="در حال بارگذاری داشبورد"
    >
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="stat-card space-y-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-24" />
          </div>
        ))}
      </div>
      <Skeleton className="h-60 w-full" />
      <span className="sr-only">در حال بارگذاری...</span>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Empty
      title="دریافت اطلاعات انجام نشد"
      text={message}
      icon="alert"
      action={
        onRetry && (
          <button type="button" className="btn-ghost btn-sm" onClick={onRetry}>
            <Icon name="refresh" size={14} />
            تلاش دوباره
          </button>
        )
      }
    />
  );
}

/** Filter buttons retain normal button keyboard semantics; no orphan tabpanels. */
export function FilterTabs<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  items: { value: T; label: ReactNode }[];
  label: string;
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          className="tab"
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Pagination({
  page,
  total,
  pageSize = 20,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="table-footer">
      <span>
        {total
          ? `${((page - 1) * pageSize + 1).toLocaleString("fa-IR")}–${Math.min(page * pageSize, total).toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")} مورد`
          : "۰ مورد"}
      </span>
      <nav className="flex items-center gap-2" aria-label="صفحه‌بندی">
        <button
          type="button"
          className="btn-ghost btn-sm btn-icon"
          aria-label="صفحه قبل"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <Icon name="back" size={15} />
        </button>
        <span className="min-w-16 text-center">
          {page.toLocaleString("fa-IR")} / {pages.toLocaleString("fa-IR")}
        </span>
        <button
          type="button"
          className="btn-ghost btn-sm btn-icon"
          aria-label="صفحه بعد"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          <Icon name="forward" size={15} />
        </button>
      </nav>
    </div>
  );
}
