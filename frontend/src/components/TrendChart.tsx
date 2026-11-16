"use client";

import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/Icon";

export interface TrendPoint {
  label: string;
  axisLabel?: string;
  count: number;
  earned: number;
}

type Metric = "count" | "earned";

function scaleFor(value: number, integer: boolean) {
  if (value <= 0) return { max: 1, ticks: [0] };
  const rough = value / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = [1, 2, 2.5, 5, 10].find((step) => step >= rough / power) || 10;
  const step = Math.max(integer ? 1 : 0, unit * power);
  const max = Math.ceil(value / step) * step;
  return {
    max,
    ticks: Array.from(
      { length: Math.round(max / step) + 1 },
      (_, index) => index * step,
    ),
  };
}

function smoothPath(points: { x: number; y: number }[]) {
  return points.reduce((path, point, index) => {
    if (!index) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const before = points[Math.max(0, index - 2)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = (point.x - previous.x) / 3;
    const clamp = (value: number) =>
      Math.max(
        Math.min(previous.y, point.y),
        Math.min(Math.max(previous.y, point.y), value),
      );
    return `${path} C ${previous.x + dx} ${clamp(previous.y + (point.y - before.y) / 6)}, ${point.x - dx} ${clamp(point.y - (next.y - previous.y) / 6)}, ${point.x} ${point.y}`;
  }, "");
}

export default function TrendChart({
  points,
  height = 260,
  moneyLabel = "تومان",
  title = "روند فعالیت و درآمد",
}: {
  points: TrendPoint[];
  height?: number;
  moneyLabel?: string;
  title?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [metric, setMetric] = useState<Metric>("count");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const resize = new ResizeObserver((entries) =>
      setWidth(Math.max(220, entries[0].contentRect.width)),
    );
    resize.observe(node);
    return () => resize.disconnect();
  }, []);
  useEffect(() => setActiveIndex(null), [points, metric]);
  const totals = points.reduce(
    (sum, point) => ({
      count: sum.count + point.count,
      earned: sum.earned + point.earned,
    }),
    { count: 0, earned: 0 },
  );
  const values = points.map((point) => Math.max(0, Number(point[metric]) || 0));
  const scale = scaleFor(Math.max(0, ...values), metric === "count");
  const left = metric === "earned" ? 75 : 42;
  const right = 18;
  const top = 22;
  const bottom = 38;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const baseline = top + innerHeight;
  const slot = innerWidth / Math.max(1, points.length);
  const x = (index: number) => left + slot * (index + 0.5);
  const y = (value: number) => baseline - (value / scale.max) * innerHeight;
  const coordinates = values.map((value, index) => ({
    x: x(index),
    y: y(value),
  }));
  const path = smoothPath(coordinates);
  const area = coordinates.length
    ? `${path} L ${x(points.length - 1)} ${baseline} L ${x(0)} ${baseline} Z`
    : "";
  const hasValues = values.some((value) => value > 0);
  const active = activeIndex === null ? null : points[activeIndex];
  const tickEvery = Math.max(
    1,
    Math.ceil(points.length / Math.max(3, Math.floor(innerWidth / 72))),
  );
  const compact = (value: number) =>
    value.toLocaleString("fa-IR", {
      notation: "compact",
      maximumFractionDigits: 1,
    });
  const selectFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!points.length) return;
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    setActiveIndex(
      Math.max(0, Math.min(points.length - 1, Math.floor((px - left) / slot))),
    );
  };
  return (
    <section
      className="workspace-trend-chart trend-chart-card card"
      aria-label={title}
    >
      <header className="trend-chart-heading">
        <span className="trend-chart-symbol">
          <Icon name="chart" size={20} />
        </span>
        <div>
          <h3>{title}</h3>
          <p>تصویر روشن‌تری از عملکرد شما</p>
        </div>
      </header>
      <div
        className="trend-chart-metrics"
        role="group"
        aria-label="نمایش نمودار"
      >
        {(["count", "earned"] as const).map((key) => (
          <button
            type="button"
            key={key}
            className="trend-metric"
            aria-pressed={metric === key}
            onClick={() => setMetric(key)}
          >
            <span>
              {key === "count" ? "تعداد کارها" : "درآمد تکمیل‌شده"}
              <i aria-hidden="true" />
            </span>
            <strong>
              {totals[key].toLocaleString("fa-IR")}
              <small>{key === "count" ? "کار" : moneyLabel}</small>
            </strong>
          </button>
        ))}
      </div>
      <div
        ref={root}
        className="workspace-trend-plot"
        role="group"
        tabIndex={points.length ? 0 : undefined}
        aria-label="جزئیات نمودار؛ برای جابه‌جایی از کلیدهای جهت استفاده کنید"
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") selectFromPointer(event);
        }}
        onPointerDown={selectFromPointer}
        onPointerLeave={(event) => {
          if (
            event.pointerType === "mouse" &&
            document.activeElement !== event.currentTarget
          )
            setActiveIndex(null);
        }}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={(event) => {
          if (
            !["ArrowRight", "ArrowLeft", "Home", "End", "Escape"].includes(
              event.key,
            ) ||
            !points.length
          )
            return;
          event.preventDefault();
          if (event.key === "Escape") {
            setActiveIndex(null);
            return;
          }
          setActiveIndex((index) =>
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? points.length - 1
                : Math.max(
                    0,
                    Math.min(
                      points.length - 1,
                      (index ?? points.length - 1) +
                        (event.key === "ArrowRight" ? 1 : -1),
                    ),
                  ),
          );
        }}
      >
        <svg
          className="workspace-trend-svg"
          viewBox={`0 0 ${width} ${height}`}
          style={{ height }}
          role="img"
          aria-label={
            metric === "count" ? "نمودار تعداد کارها" : "نمودار درآمد تکمیل‌شده"
          }
        >
          <defs>
            <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
              <stop
                offset="0%"
                stopColor="rgb(var(--accent-rgb))"
                stopOpacity="0.19"
              />
              <stop
                offset="100%"
                stopColor="rgb(var(--accent-rgb))"
                stopOpacity="0.015"
              />
            </linearGradient>
            <linearGradient id={`${id}-bar`} x1="0" x2="0" y1="0" y2="1">
              <stop
                offset="0%"
                stopColor="rgb(var(--accent-rgb))"
                stopOpacity="0.95"
              />
              <stop
                offset="100%"
                stopColor="rgb(var(--accent-rgb))"
                stopOpacity="0.3"
              />
            </linearGradient>
          </defs>
          {scale.ticks.map((value) => (
            <g key={value}>
              <line
                x1={left}
                x2={width - right}
                y1={y(value)}
                y2={y(value)}
                className="trend-grid-line"
                strokeDasharray={value ? "3 5" : undefined}
              />
              <text
                x={left - 12}
                y={y(value) + 4}
                textAnchor="end"
                className="trend-axis-label"
              >
                {metric === "count"
                  ? value.toLocaleString("fa-IR")
                  : compact(value)}
              </text>
            </g>
          ))}
          {hasValues && metric === "earned" && (
            <>
              <path d={area} fill={`url(#${id}-area)`} />
              <path d={path} className="trend-income-line" />
            </>
          )}
          {metric === "count" &&
            values.map(
              (value, index) =>
                value > 0 && (
                  <rect
                    key={index}
                    x={x(index) - Math.min(36, slot * 0.52) / 2}
                    y={y(value)}
                    width={Math.min(36, slot * 0.52)}
                    height={baseline - y(value)}
                    rx={Math.min(6, (baseline - y(value)) / 2)}
                    fill={`url(#${id}-bar)`}
                    opacity={
                      activeIndex === null || activeIndex === index ? 1 : 0.4
                    }
                  />
                ),
            )}
          {points.map(
            (point, index) =>
              (index === 0 ||
                index === points.length - 1 ||
                index % tickEvery === 0) && (
                <text
                  key={index}
                  x={x(index)}
                  y={height - 10}
                  textAnchor={
                    index === points.length - 1
                      ? "end"
                      : index === 0
                        ? "start"
                        : "middle"
                  }
                  className="trend-axis-label"
                >
                  {point.axisLabel ?? point.label}
                </text>
              ),
          )}
          {activeIndex !== null && active && (
            <g>
              <line
                x1={x(activeIndex)}
                x2={x(activeIndex)}
                y1={top}
                y2={baseline}
                className="trend-crosshair"
              />
              <circle
                cx={x(activeIndex)}
                cy={y(values[activeIndex])}
                r="6"
                className="trend-selected-point"
              />
            </g>
          )}
        </svg>
        {!hasValues && (
          <div className="trend-chart-empty">
            <Icon name="chart" size={26} />
            <p>
              {metric === "count"
                ? "در این بازه هنوز کاری ثبت نشده است."
                : "در این بازه هنوز درآمدی ثبت نشده است."}
            </p>
          </div>
        )}
        {activeIndex !== null && active && (
          <div
            className="workspace-trend-tooltip"
            role="status"
            style={{
              left: Math.max(100, Math.min(width - 100, x(activeIndex))),
              top: Math.max(
                18,
                Math.min(height - 100, y(values[activeIndex]) - 90),
              ),
            }}
          >
            <strong>{active.label}</strong>
            <span>
              <i />
              تعداد کارها<b>{active.count.toLocaleString("fa-IR")}</b>
            </span>
            <span>
              درآمد
              <b>
                {active.earned.toLocaleString("fa-IR")} {moneyLabel}
              </b>
            </span>
          </div>
        )}
      </div>
      <p className="trend-chart-help">
        <Icon name="info" size={14} />
        با لمس نمودار یا کلیدهای جهت، جزئیات هر بازه را ببینید.
      </p>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>بازه</th>
            <th>تعداد کارها</th>
            <th>درآمد ({moneyLabel})</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point, index) => (
            <tr key={index}>
              <td>{point.label}</td>
              <td>{point.count}</td>
              <td>{point.earned}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
