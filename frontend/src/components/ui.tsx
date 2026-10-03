"use client";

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
  };
  const label = ORDER_STATUS_FA[status] ?? statusFa(status);
  return <span className={`badge ${map[status] ?? "bg-line text-muted"}`}>{label}</span>;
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
  };
  return m[s] ?? s;
}

export function Stars({ value, size = "text-base" }: { value: number; size?: string }) {
  const full = Math.round(value);
  return (
    <span className={`${size} text-warn`} dir="ltr" title={String(value)}>
      {"★".repeat(full)}
      <span className="text-line">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function OrderSteps({ status }: { status: string }) {
  const idx = ORDER_STEPS.indexOf(status);
  return (
    <div className="flex items-center gap-1 overflow-x-auto py-2">
      {ORDER_STEPS.map((s, i) => (
        <div key={s} className="flex min-w-fit items-center gap-1">
          <div
            className={`flex h-6 items-center rounded-full px-2 text-[11px] font-bold ${
              i <= idx ? "bg-accent text-white" : "bg-panel text-muted border border-line"
            }`}
          >
            {ORDER_STATUS_FA[s]}
          </div>
          {i < ORDER_STEPS.length - 1 && (
            <div className={`h-0.5 w-4 ${i < idx ? "bg-brand" : "bg-line"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="card flex flex-col items-center gap-2 p-10 text-center text-muted">
      <Icon name="archive" size={30} className="opacity-50" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export function Spinner({ label = "در حال بارگذاری..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-brand" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Alert({ children, tone = "danger" }: { children: React.ReactNode; tone?: "danger" | "success" | "warn" | "info" }) {
  const cls = {
    danger: "border-danger/40 text-danger bg-danger/10",
    success: "border-success/40 text-success bg-success/10",
    warn: "border-warn/40 text-warn bg-warn/10",
    info: "border-brand/40 text-accent bg-accent/10",
  }[tone];
  return <div className={`rounded-xl border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}
