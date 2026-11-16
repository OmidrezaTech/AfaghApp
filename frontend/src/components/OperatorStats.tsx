"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Empty, Spinner, StatCard, ErrorState } from "@/components/ui";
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
  hourly?: { hour: string; count: number; earned?: number }[];
  daily?: { date: string; count: number; earned?: number }[];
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

type TrendRange =
  | "day"
  | "week"
  | "month"
  | "monthWeeks"
  | "threeMonths"
  | "sixMonths"
  | "year";
const TREND_RANGES: { id: TrendRange; label: string; title: string }[] = [
  { id: "day", label: "روز", title: "روند ۲۴ ساعت اخیر — ساعتی" },
  { id: "week", label: "هفته", title: "روند هفته اخیر — روزانه" },
  { id: "month", label: "۳۰ روز", title: "روند ۳۰ روز اخیر — روزانه" },
  { id: "monthWeeks", label: "ماه", title: "روند ماه اخیر — هفتگی" },
  { id: "threeMonths", label: "۳ ماه", title: "روند سه‌ماهه — ماهانه" },
  { id: "sixMonths", label: "۶ ماه", title: "روند شش‌ماهه — ماهانه" },
  { id: "year", label: "یک سال", title: "روند یک‌سال اخیر — ماهانه" },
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

function jalaliDateLabel(
  key: string,
  options: Intl.DateTimeFormatOptions,
): string {
  const [datePart, hourPart] = key.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const hour = hourPart === undefined ? 12 : Number(hourPart);
  const date = new Date(Date.UTC(y, m - 1, d, hour));
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    ...options,
    timeZone: "UTC",
  }).format(date);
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
export default function OperatorStats({
  endpoint,
  dashboardLayout = false,
  teamMemberLayout = false,
  showRangeControls = false,
}: {
  endpoint: string;
  dashboardLayout?: boolean;
  teamMemberLayout?: boolean;
  showRangeControls?: boolean;
}) {
  const [stats, setStats] = useState<OperatorStatsData | null>(null);
  const [error, setError] = useState("");
  const [trendRange, setTrendRange] = useState<TrendRange>(
    teamMemberLayout ? "monthWeeks" : "sixMonths",
  );

  useEffect(() => {
    api
      .get<OperatorStatsData>(endpoint)
      .then(setStats)
      .catch((e) => setError(e.message));
  }, [endpoint]);

  if (error) return <ErrorState message={error} />;
  if (!stats) return <Spinner />;

  const maxCat = Math.max(1, ...stats.byCategory.map((c) => c.total));
  const completed = Number(stats.byStatus["completed"] ?? 0);
  const cancelled = Number(stats.byStatus["cancelled"] ?? 0);
  const disputed = Number(stats.byStatus["disputed"] ?? 0);
  const successRate = stats.total
    ? Math.round((completed / stats.total) * 100)
    : 0;
  const disputeRate = stats.total
    ? Math.round((disputed / stats.total) * 100)
    : 0;
  const trendPoints = (() => {
    if (trendRange === "day") {
      return (stats.hourly ?? []).slice(-24).map((point, index) => ({
        label: jalaliDateLabel(point.hour, {
          weekday: "long",
          day: "numeric",
          month: "long",
          hour: "2-digit",
        }),
        axisLabel:
          index % 3 === 0 || index === 23
            ? jalaliDateLabel(point.hour, { hour: "2-digit" })
            : "",
        count: point.count,
        earned: point.earned ?? 0,
      }));
    }
    if (trendRange === "monthWeeks") {
      const days = (stats.daily ?? []).slice(-30);
      const weeks: {
        first: (typeof days)[number];
        last: (typeof days)[number];
        count: number;
        earned: number;
      }[] = [];
      for (let index = 0; index < days.length; index += 7) {
        const slice = days.slice(index, index + 7);
        if (!slice.length) continue;
        weeks.push({
          first: slice[0],
          last: slice[slice.length - 1],
          count: slice.reduce((sum, point) => sum + point.count, 0),
          earned: slice.reduce((sum, point) => sum + (point.earned ?? 0), 0),
        });
      }
      return weeks.map((week, index) => {
        const weekLabel = `هفته ${(index + 1).toLocaleString("fa-IR")}`;
        return {
          label: `${weekLabel} · ${jalaliDateLabel(week.first.date, { day: "numeric", month: "short" })} تا ${jalaliDateLabel(week.last.date, { day: "numeric", month: "short" })}`,
          axisLabel: weekLabel,
          count: week.count,
          earned: week.earned,
        };
      });
    }
    if (trendRange === "week" || trendRange === "month") {
      const points = (stats.daily ?? []).slice(
        trendRange === "week" ? -7 : -30,
      );
      return points.map((point, index) => ({
        // تاریخ کامل بدون سال در راهنما می‌آید؛ روی محور فقط روز هفته نمایش داده می‌شود.
        label: jalaliDateLabel(point.date, {
          weekday: "long",
          day: "numeric",
          month: "short",
        }),
        axisLabel:
          trendRange === "week"
            ? jalaliDateLabel(point.date, { weekday: "short" })
            : index % 5 === 0 || index === points.length - 1
              ? jalaliDateLabel(point.date, { day: "numeric" })
              : "",
        count: point.count,
        earned: point.earned ?? 0,
      }));
    }
    const limit =
      trendRange === "threeMonths" ? 3 : trendRange === "sixMonths" ? 6 : 12;
    return stats.monthly.slice(-limit).map((point) => ({
      label: jalaliMonthLabel(point.month),
      axisLabel: jalaliMonthLabel(point.month),
      count: point.count,
      earned: point.earned ?? 0,
    }));
  })();
  const trendTitle = TREND_RANGES.find(
    (range) => range.id === trendRange,
  )?.title;
  const visibleRanges = teamMemberLayout
    ? TREND_RANGES.filter((range) =>
        ["day", "week", "monthWeeks"].includes(range.id),
      )
    : TREND_RANGES.filter((range) => range.id !== "monthWeeks");
  const categoryPanel =
    stats.byCategory.length > 0 ? (
      <div
        className={`card ${dashboardLayout ? "operator-stats-category-card" : "p-5"}`}
      >
        <h3 className="mb-4 flex items-center gap-2 text-xs font-bold text-muted">
          <Icon name="badge" size={14} className="text-accent" />
          مهارت‌ها — توزیع کارها بر اساس دسته‌بندی
        </h3>
        <div className={dashboardLayout ? "space-y-3" : "space-y-3.5"}>
          {(dashboardLayout
            ? stats.byCategory.slice(0, 6)
            : stats.byCategory
          ).map((c, i) => (
            <div key={c.name}>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-bold">
                  <span
                    className={`inline-block h-2 w-2 shrink-0 rounded-full ${i === 0 ? "bg-brand" : "bg-muted/50"}`}
                  />
                  <span className="truncate">{c.name}</span>
                  {i === 0 && (
                    <span className="badge shrink-0 bg-accent/10 text-accent">
                      تخصص اصلی
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-muted">
                  <b className="text-ink">{c.total.toLocaleString("fa-IR")}</b>{" "}
                  کار
                  {c.completed > 0 && (
                    <span className="text-success">
                      {" "}
                      · {c.completed.toLocaleString("fa-IR")} تکمیل
                    </span>
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/40">
                <div
                  className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                  style={{ width: `${Math.max(5, (c.total / maxCat) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        {!dashboardLayout && (
          <p className="mt-4 rounded-xl bg-panel2 p-3 text-[13px] leading-5 text-muted">
            بیشترین تجربه شما در «{stats.byCategory[0].name}» است. با بررسی
            دسته‌های دیگر می‌توانید حوزه‌های تازه‌ای برای فعالیت پیدا کنید.
          </p>
        )}
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      {/* خلاصه عملکرد */}
      {!dashboardLayout && (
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
            label="نرخ ارجاع به داوری"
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
      )}

      {stats.total === 0 ? (
        <Empty text="هنوز کاری انجام نداده است" />
      ) : (
        <>
          {(dashboardLayout || teamMemberLayout || showRangeControls) && (
            <div
              className="operator-chart-range"
              role="group"
              aria-label="بازه زمانی نمودار"
            >
              {visibleRanges.map((range) => (
                <button
                  key={range.id}
                  type="button"
                  className={
                    trendRange === range.id ? "operator-chart-range-active" : ""
                  }
                  aria-pressed={trendRange === range.id}
                  onClick={() => setTrendRange(range.id)}
                >
                  {range.label}
                </button>
              ))}
            </div>
          )}
          {dashboardLayout || teamMemberLayout ? (
            <>
              <div
                className={`operator-stats-dashboard-grid ${categoryPanel ? "has-categories" : "chart-only"}`}
              >
                <TrendChart
                  points={trendPoints}
                  height={240}
                  moneyLabel="تومان"
                  title={trendTitle}
                />
                {categoryPanel}
              </div>
            </>
          ) : (
            <>
              <TrendChart
                points={trendPoints}
                height={240}
                moneyLabel="تومان"
                title={trendTitle}
              />
              {categoryPanel}
            </>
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
