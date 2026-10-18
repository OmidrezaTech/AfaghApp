"use client";

import { useState } from "react";

/**
 * نمودار ترکیبی: میله (تعداد کار) + خط (درآمد تکمیل‌شده) — SVG خالص بدون وابستگی.
 * برای دید کلی بالای گزارش‌ها و نمودارهای عملکرد.
 */

export interface TrendPoint {
  label: string; // برچسب (ماه شمسی یا روز)
  axisLabel?: string; // برچسب کوتاه محور برای بازه‌های پرتراکم
  count: number; // میله: تعداد کار
  earned: number; // خط: درآمد
}

export default function TrendChart({
  points,
  height = 240,
  moneyLabel = "",
  title = "روند تعداد کار و درآمد تکمیل‌شده",
}: {
  points: TrendPoint[];
  height?: number;
  moneyLabel?: string;
  title?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  if (points.length === 0) return null;

  const W = 600;
  const H = height;
  const PAD_X = 34;
  const PAD_RIGHT = 100;
  const PAD_TOP = 26;
  const PAD_BOTTOM = 26;
  const innerW = W - PAD_X - PAD_RIGHT;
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

  const linePath = (() => {
    const coordinates = points.map((p, i) => ({ x: lineX(i), y: lineY(p.earned) }));
    if (coordinates.length === 1) return `M ${coordinates[0].x} ${coordinates[0].y}`;
    return coordinates.reduce((path, point, i) => {
      if (i === 0) return `M ${point.x} ${point.y}`;
      const previous = coordinates[i - 1];
      const beforePrevious = coordinates[Math.max(0, i - 2)];
      const next = coordinates[Math.min(coordinates.length - 1, i + 1)];
      const dx = point.x - previous.x;
      const segmentMinY = Math.min(previous.y, point.y);
      const segmentMaxY = Math.max(previous.y, point.y);
      const clampToSegment = (value: number) =>
        Math.max(segmentMinY, Math.min(segmentMaxY, value));
      const cp1x = previous.x + dx / 3;
      const cp1y = clampToSegment(previous.y + ((point.y - beforePrevious.y) / 6));
      const cp2x = point.x - dx / 3;
      const cp2y = clampToSegment(point.y - ((next.y - previous.y) / 6));
      return `${path} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${point.x} ${point.y}`;
    }, "");
  })();
  const areaPath = `${linePath} L ${lineX(points.length - 1)} ${PAD_TOP + innerH} L ${lineX(0)} ${PAD_TOP + innerH} Z`;

  const hasEarned = points.some((p) => p.earned > 0);
  const compactMoney = (value: number) => {
    const unit = value >= 1_000_000_000 ? 1_000_000_000 : value >= 1_000_000 ? 1_000_000 : value >= 1_000 ? 1_000 : 1;
    const suffix = unit === 1_000_000_000 ? " میلیارد" : unit === 1_000_000 ? " میلیون" : unit === 1_000 ? " هزار" : "";
    return `${(value / unit).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}${suffix}`;
  };
  const incomeTicks = hasEarned ? [0, 0.25, 0.5, 0.75, 1] : [0];

  return (
    <div className="trend-chart-card card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-muted">
          {title}
        </span>
        <span className="text-[10px] text-muted">برای دیدن جزئیات، روی نمودار بروید</span>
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
              درآمد ({moneyLabel || "تومان"})
            </span>
          )}
        </span>
      </div>

      <div className="trend-chart-canvas" onPointerLeave={(event) => { if (event.pointerType === "mouse") setActiveIndex(null); }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="trend-chart-svg w-full" style={{ direction: "ltr" }} role="img" aria-label="نمودار ترکیبی تعداد کارها و درآمد تکمیل‌شده">
        {/* خطوط راهنمای درآمد پشت داده‌ها */}
        {incomeTicks.map((fraction) => {
          const y = lineY(maxEarned * fraction);
          return <line key={fraction} x1={PAD_X} x2={W - PAD_RIGHT} y1={y} y2={y} stroke="currentColor" className="text-line" strokeDasharray="3 5" strokeWidth={fraction === 0 ? 1.5 : 1} />;
        })}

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
              {p.axisLabel ?? p.label}
            </text>
          </g>
        ))}

        {/* خط درآمد روی میله‌ها رسم می‌شود تا هر دو سری داده خوانا بمانند */}
        {hasEarned && (
          <path
            d={linePath}
            fill="none"
            stroke="rgb(var(--warn-rgb))"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        )}
        {points.map((p, i) => (
          <g
            key={`income-${i}`}
            className="trend-chart-point"
            onPointerEnter={() => setActiveIndex(i)}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") setActiveIndex(null); }}
            onClick={() => setActiveIndex(i)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setActiveIndex(i);
              }
            }}
            onFocus={() => setActiveIndex(i)}
            onBlur={() => setActiveIndex(null)}
            tabIndex={0}
            role="button"
            aria-label={`${p.label}: ${p.count} کار، درآمد ${p.earned.toLocaleString("fa-IR")} ${moneyLabel || "تومان"}`}
          >
            <circle className="trend-chart-hit-target" cx={lineX(i)} cy={lineY(p.earned)} r="13" fill="transparent" pointerEvents="all">
              <title>{`${p.label}: ${p.count} کار، درآمد ${p.earned.toLocaleString("fa-IR")} ${moneyLabel || "تومان"}`}</title>
            </circle>
            {p.earned > 0 && <circle cx={lineX(i)} cy={lineY(p.earned)} r={activeIndex === i ? 5 : 3.5} fill="rgb(var(--warn-rgb))" stroke="rgb(var(--panel-rgb))" strokeWidth="2" pointerEvents="none" />}
          </g>
        ))}

        {/* برچسب‌های محور Y درآمد */}
        {incomeTicks.map((fraction) => {
          const y = lineY(maxEarned * fraction);
          return (
            <g key={fraction}>
              <text x={W - 4} y={y + 4} textAnchor="end" className="fill-muted" fontSize="10">{compactMoney(maxEarned * fraction)}</text>
            </g>
          );
        })}
        <text x={W - 4} y={PAD_TOP - 10} textAnchor="end" className="fill-muted" fontSize="9">{moneyLabel || "تومان"}</text>
      </svg>
      {activeIndex !== null && points[activeIndex] && (
        <div
          className="trend-chart-tooltip"
          style={{ left: `${(lineX(activeIndex) / W) * 100}%`, top: `${(Math.max(PAD_TOP + 52, lineY(points[activeIndex].earned)) / H) * 100}%` }}
          role="status"
        >
          <strong>{points[activeIndex].label}</strong>
          <span>{points[activeIndex].count.toLocaleString("fa-IR")} کار</span>
          <b>{points[activeIndex].earned.toLocaleString("fa-IR")} {moneyLabel || "تومان"}</b>
        </div>
      )}
      </div>
    </div>
  );
}
