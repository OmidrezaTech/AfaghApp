"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Empty, Spinner, Stars } from "@/components/ui";
import { money } from "@/lib/types";
import Icon, { type IconName } from "@/components/Icon";

export interface OperatorStatsData {
  total: number;
  byStatus: Record<string, string | number>;
  byCategory: { name: string; total: number; completed: number; earned: number }[];
  monthly: { month: string; count: number }[];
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
  "from-brand to-brand/60",
  "from-success to-success/60",
  "from-warn to-warn/60",
  "from-danger to-danger/60",
  "from-brand-dark to-brand-dark/60",
];

/** نام ماه شمسی از کلید میلادی YYYY-MM (با Intl) */
function jalaliMonthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  const s = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "long", timeZone: "UTC" }).format(d);
  return s;
}

function SummaryCard({
  icon,
  value,
  label,
  tone = "text-brand",
}: {
  icon: IconName;
  value: React.ReactNode;
  label: string;
  tone?: string;
}) {
  return (
    <div className="card relative overflow-hidden p-3.5 text-center">
      <div className={`mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-panel2 ${tone}`}>
        <Icon name={icon} size={16} />
      </div>
      <div className={`text-lg font-black ${tone}`}>{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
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
    api.get<OperatorStatsData>(endpoint).then(setStats).catch((e) => setError(e.message));
  }, [endpoint]);

  if (error) return null; // بخش اختیاری است - بی‌صدا مخفی
  if (!stats) return <Spinner />;

  const maxCat = Math.max(1, ...stats.byCategory.map((c) => c.total));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.count));
  const completed = Number(stats.byStatus["completed"] ?? 0);
  const cancelled = Number(stats.byStatus["cancelled"] ?? 0);
  const disputed = Number(stats.byStatus["disputed"] ?? 0);
  const successRate = stats.total ? Math.round((completed / stats.total) * 100) : 0;
  const disputeRate = stats.total ? Math.round((disputed / stats.total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* خلاصه عملکرد */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard icon="box" value={stats.total.toLocaleString("fa-IR")} label="کل کارها" />
        <SummaryCard icon="check" value={`${successRate.toLocaleString("fa-IR")}٪`} label="نرخ تکمیل" tone="text-success" />
        <SummaryCard
          icon="bell"
          value={`${disputeRate.toLocaleString("fa-IR")}٪`}
          label="نرخ داوری (نقطه ضعف)"
          tone={disputeRate > 0 ? "text-danger" : "text-muted"}
        />
        <div className="card relative overflow-hidden p-3.5 text-center">
          <div className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-panel2 text-warn">
            <Icon name="star" size={16} />
          </div>
          <div className="flex justify-center">
            <Stars value={stats.avgRating} size="text-sm" />
          </div>
          <div className="text-[11px] text-muted">امتیاز ({stats.ratingCount.toLocaleString("fa-IR")} نظر)</div>
        </div>
      </div>

      {stats.total === 0 ? (
        <Empty text="هنوز کاری انجام نداده است" />
      ) : (
        <>
          {/* مهارت‌ها: دسته‌بندی کارها */}
          {stats.byCategory.length > 0 && (
            <div className="card p-5">
              <h3 className="mb-4 flex items-center gap-2 text-xs font-bold text-muted">
                <Icon name="badge" size={14} className="text-brand" />
                مهارت‌ها — توزیع کارها بر اساس دسته‌بندی
              </h3>
              <div className="space-y-3.5">
                {stats.byCategory.map((c, i) => (
                  <div key={c.name}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-bold">
                        <span className={`inline-block h-2 w-2 rounded-full ${i === 0 ? "bg-brand" : "bg-muted/50"}`} />
                        {c.name}
                        {i === 0 && <span className="badge bg-brand/10 text-brand">تخصص اصلی</span>}
                      </span>
                      <span className="text-muted">
                        <b className="text-ink">{c.total.toLocaleString("fa-IR")}</b> کار
                        {c.completed > 0 && (
                          <span className="text-success"> · {c.completed.toLocaleString("fa-IR")} تکمیل</span>
                        )}
                        {c.earned > 0 && <span className="text-success"> · {money(c.earned)}</span>}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-line/40">
                      <div
                        className={`h-full rounded-full bg-gradient-to-l ${BAR_COLORS[i % BAR_COLORS.length]}`}
                        style={{ width: `${Math.max(5, (c.total / maxCat) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 rounded-xl bg-panel2 p-3 text-[11px] leading-5 text-muted">
                💡 بیشترین تجربه در «{stats.byCategory[0].name}» است. دسته‌هایی که کار کمتری دارند،
                نقطه ضعف مهارتی محسوب می‌شوند — برای مدیریت بهتر روی آن‌ها تمرکز کنید.
              </p>
            </div>
          )}

          {/* روند ۶ ماه اخیر */}
          <div className="card p-5">
            <h3 className="mb-4 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="clock" size={14} className="text-brand" />
              روند کاری ۶ ماه اخیر
            </h3>
            <div className="flex h-32 items-end justify-between gap-2 rounded-xl bg-panel2/50 p-3">
              {stats.monthly.map((m, i) => (
                <div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-1.5">
                  <span className={`text-[10px] font-black ${m.count ? "text-brand" : "text-transparent"}`}>
                    {m.count.toLocaleString("fa-IR")}
                  </span>
                  <div
                    className={`w-full max-w-9 rounded-t-lg transition-all ${
                      m.count ? "bg-gradient-to-t from-brand/50 to-brand" : "bg-line/40"
                    }`}
                    style={{ height: `${Math.max(6, (m.count / maxMonth) * 90)}px` }}
                    title={`${jalaliMonthLabel(m.month)}: ${m.count.toLocaleString("fa-IR")} کار`}
                  />
                  <span className="text-[9px] leading-3 text-muted">{jalaliMonthLabel(m.month)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* وضعیت کارها */}
          <div className="card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Icon name="archive" size={14} className="text-brand" />
              وضعیت کارها
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(stats.byStatus).map(([k, v]) => (
                <span key={k} className="badge bg-panel2 text-ink">
                  {STATUS_FA[k] ?? k}: <b>{Number(v).toLocaleString("fa-IR")}</b>
                </span>
              ))}
              {cancelled > 0 && (
                <span className="badge bg-danger/10 text-danger">
                  ⚠️ {cancelled.toLocaleString("fa-IR")} کار لغوشده — علت را بررسی کنید
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
