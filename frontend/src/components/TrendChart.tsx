"use client";

/**
 * نمودار ترکیبی: میله (تعداد کار) + خط (درآمد تکمیل‌شده) — SVG خالص بدون وابستگی.
 * برای دید کلی بالای گزارش‌ها و نمودارهای عملکرد.
 */

export interface TrendPoint {
  label: string; // برچسب (ماه شمسی یا روز)
  count: number; // میله: تعداد کار
  earned: number; // خط: درآمد
}

export default function TrendChart({
  points,
  height = 180,
  moneyLabel = "",
}: {
  points: TrendPoint[];
  height?: number;
  moneyLabel?: string;
}) {
  if (points.length === 0) return null;

  const W = 600;
  const H = height;
  const PAD_X = 34;
  const PAD_TOP = 26;
  const PAD_BOTTOM = 26;
  const innerW = W - PAD_X * 2;
  const innerH = H - PAD_TOP - PAD_BOTTOM;

  const maxCount = Math.max(1, ...points.map((p) => p.count));
  const maxEarned = Math.max(1, ...points.map((p) => p.earned));
  const slot = innerW / points.length;
  const barW = Math.min(34, slot * 0.5);

  // مختصات
  const barX = (i: number) => PAD_X + i * slot + (slot - barW) / 2;
  const barH = (v: number) => (v / maxCount) * (innerH - 10);
  const barY = (v: number) => PAD_TOP + innerH - barH(v);
  // خط درآمد: نقطه وسط هر اسلات
  const lineX = (i: number) => PAD_X + i * slot + slot / 2;
  const lineY = (v: number) =>
    PAD_TOP + innerH - (v / maxEarned) * (innerH - 10);

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${lineX(i)} ${lineY(p.earned)}`)
    .join(" ");
  const areaPath = `${linePath} L ${lineX(points.length - 1)} ${PAD_TOP + innerH} L ${lineX(0)} ${PAD_TOP + innerH} Z`;

  const hasEarned = points.some((p) => p.earned > 0);

  return (
    <div className="rounded-lg border border-line bg-panel p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-muted">
          دید کلی — میله: تعداد کار · خط: درآمد تکمیل‌شده
        </span>
        <span className="flex items-center gap-3 text-[10px] text-muted">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded bg-accent" /> تعداد کار
          </span>
          {hasEarned && (
            <span className="flex items-center gap-1">
              <svg width="14" height="6">
                <line
                  x1="0"
                  y1="3"
                  x2="14"
                  y2="3"
                  stroke="rgb(var(--warn-rgb))"
                  strokeWidth="2"
                />
              </svg>
              درآمد {moneyLabel}
            </span>
          )}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ direction: "ltr" }}
        role="img"
        aria-label="نمودار روند کار و درآمد"
      >
        {/* خطوط راهنما */}
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={PAD_X}
            x2={W - PAD_X}
            y1={PAD_TOP + innerH * (1 - f)}
            y2={PAD_TOP + innerH * (1 - f)}
            stroke="currentColor"
            className="text-line"
            strokeDasharray="3 5"
            strokeWidth="1"
          />
        ))}
        {/* خط پایه */}
        <line
          x1={PAD_X}
          x2={W - PAD_X}
          y1={PAD_TOP + innerH}
          y2={PAD_TOP + innerH}
          stroke="currentColor"
          className="text-line"
          strokeWidth="1.5"
        />

        {/* ناحیه زیر خط درآمد */}
        {hasEarned && <path d={areaPath} fill="rgb(var(--warn-rgb) / 0.06)" />}

        {/* میله‌ها */}
        {points.map((p, i) => (
          <g key={i}>
            <rect
              x={barX(i)}
              y={p.count ? barY(p.count) : PAD_TOP + innerH - 2}
              width={barW}
              height={p.count ? Math.max(3, barH(p.count)) : 2}
              rx={5}
              className={p.count ? "fill-accent" : "fill-line"}
              opacity={p.count ? 0.9 : 0.5}
            >
              <title>{`${p.label}: ${p.count} کار${p.earned ? ` — ${p.earned.toLocaleString("fa-IR")} تومان` : ""}`}</title>
            </rect>
            {/* مقدار بالای میله */}
            {p.count > 0 && (
              <text
                x={barX(i) + barW / 2}
                y={barY(p.count) - 6}
                textAnchor="middle"
                className="fill-ink"
                fontSize="11"
                fontWeight="700"
              >
                {p.count.toLocaleString("fa-IR")}
              </text>
            )}
            {/* برچسب زیر میله */}
            <text
              x={lineX(i)}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted"
              fontSize="10"
            >
              {p.label}
            </text>
          </g>
        ))}

        {/* خط درآمد + نقاط */}
        {hasEarned && (
          <>
            <path
              d={linePath}
              fill="none"
              stroke="rgb(var(--warn-rgb))"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {points.map((p, i) =>
              p.earned > 0 ? (
                <circle
                  key={i}
                  cx={lineX(i)}
                  cy={lineY(p.earned)}
                  r="4"
                  fill="rgb(var(--warn-rgb))"
                  stroke="rgb(var(--panel-rgb))"
                  strokeWidth="2"
                >
                  <title>{`${p.label}: ${Math.round(p.earned).toLocaleString("fa-IR")} تومان`}</title>
                </circle>
              ) : null,
            )}
          </>
        )}
      </svg>
    </div>
  );
}
