"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Empty, Spinner, StatCard, ErrorState } from "@/components/ui";
import { money } from "@/lib/types";
import Icon, { type IconName } from "@/components/Icon";
import TrendChart from "@/components/TrendChart";

export interface OperatorStatsData {
  total: number;
  byStatus: Record<string, string | number>;
  byCategory: {
    name: string;
    total: number;
    completed: number;
    earned: number;
  }[];
  monthly: { month: string; count: number; earned?: number }[];
  avgRating: number;
  ratingCount: number;
}

const STATUS_FA: Record<string, string> = {
  created: "ثبت‌شده",
  accepted: "پذیرفته‌شده",
  invoiced: "فاکتورخورده",
  paid: "پرداخت‌شده",
  in_progress: "در حال انجام",
  delivered: "تحویل‌شده",
  completed: "تکمیل‌شده",
  disputed: "داوری",
  cancelled: "لغوشده",
};

/** پالت رنگ نوارها برای تفکیک بصری دسته‌ها */
const BAR_COLORS = [
  "bg-accent",
  "bg-success",
  "bg-warn",
  "bg-muted",
  "bg-accent/60",
];

/** نام ماه شمسی از کلید میلادی YYYY-MM (با Intl) */
function jalaliMonthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  const s = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    month: "long",
    timeZone: "UTC",
  }).format(d);
  return s;
}

function SummaryCard({
  icon,
  value,
  label,
  tone = "text-accent",
}: {
  icon: IconName;
  value: React.ReactNode;
  label: string;
  tone?: string;
}) {
  return (
    <StatCard
      label={label}
      value={<span className={tone}>{value}</span>}
      icon={icon}
    />
  );
}

/**
 * نمودار عملکرد اپراتور: خلاصه، مهارت‌ها (دسته‌بندی) و روند ۶ ماه اخیر.
 * برای خودِ اپراتور، ادمین و مدیر موسسه (اعضای تیم) استفاده می‌شود.
 */
export default function OperatorStats({ endpoint }: { endpoint: string }) {
  const [stats, setStats] = useState<OperatorStatsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<OperatorStatsData>(endpoint)
      .then(setStats)
      .catch((e) => setError(e.message));
  }, [endpoint]);

  if (error) return <ErrorState message={error} />;
  if (!stats) return <Spinner />;

  const maxCat = Math.max(1, ...stats.byCategory.map((c) => c.total));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.count));
  const completed = Number(stats.byStatus["completed"] ?? 0);
  const cancelled = Number(stats.byStatus["cancelled"] ?? 0);
  const disputed = Number(stats.byStatus["disputed"] ?? 0);
  const successRate = stats.total
    ? Math.round((completed / stats.total) * 100)
    : 0;
  const disputeRate = stats.total
    ? Math.round((disputed / stats.total) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* خلاصه عملکرد */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard
          icon="box"
          value={stats.total.toLocaleString("fa-IR")}
          label="کل کارها"
        />
        <SummaryCard
          icon="check"
          value={`${successRate.toLocaleString("fa-IR")}٪`}
          label="نرخ تکمیل"
          tone="text-success"
        />
        <SummaryCard
          icon="bell"
          value={`${disputeRate.toLocaleString("fa-IR")}٪`}
          label="نرخ داوری (نقطه ضعف)"
          tone={disputeRate > 0 ? "text-danger" : "text-muted"}
        />
        <StatCard
          label="امتیاز"
          icon="star"
          value={
            stats.avgRating
              ? stats.avgRating.toLocaleString("fa-IR", {
                  maximumFractionDigits: 1,
                })
              : "—"
          }
          hint={`${stats.ratingCount.toLocaleString("fa-IR")} نظر`}
        />
      </div>

      {stats.total === 0 ? (
        <Empty text="هنوز کاری انجام نداده است" />
      ) : (
        <>
          {/* دید کلی: میله (تعداد) + خط (درآمد) */}
          <TrendChart
            points={stats.monthly.map((m) => ({
              label: jalaliMonthLabel(m.month),
              count: m.count,
              earned: m.earned ?? 0,
            }))}
          />

          {/* مهارت‌ها: دسته‌بندی کارها */}
          {stats.byCategory.length > 0 && (
            <div className="card p-5">
              <h3 className="mb-4 flex items-center gap-2 text-xs font-bold text-muted">
                <Icon name="badge" size={14} className="text-accent" />
                مهارت‌ها — توزیع کارها بر اساس دسته‌بندی
              </h3>
              <div className="space-y-3.5">
                {stats.byCategory.map((c, i) => (
                  <div key={c.name}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-bold">
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${i === 0 ? "bg-brand" : "bg-muted/50"}`}
                        />
                        {c.name}
                        {i === 0 && (
                          <span className="badge bg-accent/10 text-accent">
                            تخصص اصلی
                          </span>
                        )}
                      </span>
                      <span className="text-muted">
                        <b className="text-ink">
                          {c.total.toLocaleString("fa-IR")}
                        </b>{" "}
                        کار
                        {c.completed > 0 && (
                          <span className="text-success">
                            {" "}
                            · {c.completed.toLocaleString("fa-IR")} تکمیل
                          </span>
                        )}
                        {c.earned > 0 && (
                          <span className="text-success">
                            {" "}
                            · {money(c.earned)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/40">
                      <div
                        className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                        style={{
                          width: `${Math.max(5, (c.total / maxCat) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 rounded-xl bg-panel2 p-3 text-[11px] leading-5 text-muted">
                بیشترین تجربه در «{stats.byCategory[0].name}» است. دسته‌هایی که
                کار کمتری دارند، نقطه ضعف مهارتی محسوب می‌شوند — برای مدیریت
                بهتر روی آن‌ها تمرکز کنید.
              </p>
            </div>
          )}

          {/* وضعیت کارها */}
          <div className="card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="archive" size={14} className="text-accent" />
              وضعیت کارها
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(stats.byStatus).map(([k, v]) => (
                <span key={k} className="badge bg-panel2 text-ink">
                  {STATUS_FA[k] ?? k}:{" "}
                  <b>{Number(v).toLocaleString("fa-IR")}</b>
                </span>
              ))}
              {cancelled > 0 && (
                <span className="badge bg-danger/10 text-danger">
                  {cancelled.toLocaleString("fa-IR")} کار لغوشده — علت را بررسی
                  کنید
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
