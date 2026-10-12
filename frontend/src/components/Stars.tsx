"use client";

import { useState } from "react";

/**
 * نمایش امتیاز با ستاره‌های طلایی.
 * نیم‌امتیاز (مثل ۳٫۵) پشتیبانی می‌شود: ستاره‌ی نیمه با کلیپ افقی
 * روی «نصف طلایی / نصف خاکستری» برش می‌خورد.
 */
export default function Stars({
  value,
  size = 22,
  showValue = true,
  animate = true,
}: {
  value: number;
  /** اندازه ستاره بر حسب پیکسل */
  size?: number;
  /** نمایش عدد امتیاز کنار ستاره‌ها */
  showValue?: boolean;
  animate?: boolean;
}) {
  const full = Math.floor(value);
  const half = value - full >= 0.5;

  return (
    <span className="inline-flex items-center gap-1" dir="ltr">
      {[0, 1, 2, 3, 4].map((i) => {
        const isFull = i < full;
        const isHalf = i === full && half;
        const cls = animate ? "star-item" : "";

        return (
          <span
            key={i}
            className="relative inline-block leading-none"
            style={{ width: size, height: size }}
            aria-hidden="true"
          >
            {/* ستاره خالی (پس‌زمینه) */}
            <span className={`star-empty block ${cls}`} style={{ fontSize: size }}>
              ★
            </span>

            {/* لایه طلایی روی آن — کامل یا نیمه */}
            {(isFull || isHalf) && (
              <span
                className={`star-gold absolute inset-0 block ${cls} ${
                  animate ? "star-gold-animated" : ""
                }`}
                style={{
                  fontSize: size,
                  width: isHalf ? size / 2 : size,
                  overflow: "hidden",
                }}
              >
                ★
              </span>
            )}
          </span>
        );
      })}

      {showValue && (
        <span className="mr-1 text-xs font-bold text-warn" dir="ltr">
          {value.toFixed(1)}
        </span>
      )}
    </span>
  );
}

/**
 * انتخاب امتیاز توسط کاربر — با پشتیبانی نیم‌امتیاز.
 * کلیک روی نیمه چپ هر ستاره، نیم‌امتیاز می‌دهد.
 */
export function StarPicker({
  value,
  onChange,
  size = 34,
}: {
  value: number;
  onChange: (v: number) => void;
  size?: number;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div
      className="flex items-center justify-center gap-1"
      onMouseLeave={() => setHover(0)}
      dir="ltr"
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          aria-label={`${i} ستاره`}
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
          onClick={(e) => {
            // نیمه چپ = نیم‌امتیاز، نیمه راست = امتیاز کامل
            const rect = e.currentTarget.getBoundingClientRect();
            const isLeftHalf = e.clientX - rect.left < rect.width / 2;
            onChange(isLeftHalf ? i - 0.5 : i);
          }}
          className="cursor-pointer rounded-md p-0.5 transition-transform hover:scale-110"
        >
          <StarSingle filled={shown >= i} half={shown >= i - 0.5 && shown < i} size={size} />
        </button>
      ))}
    </div>
  );
}

/** یک ستاره با حالت کامل/نیمه/خالی */
function StarSingle({
  filled,
  half,
  size,
}: {
  filled: boolean;
  half: boolean;
  size: number;
}) {
  return (
    <span className="relative inline-block leading-none" style={{ width: size, height: size }}>
      <span className="star-empty block" style={{ fontSize: size }}>
        ★
      </span>
      {(filled || half) && (
        <span
          className="star-gold star-gold-animated absolute inset-0 block"
          style={{ fontSize: size, width: half ? size / 2 : size, overflow: "hidden" }}
        >
          ★
        </span>
      )}
    </span>
  );
}

const QUALITY_FA: Record<string, string> = {
  "0.5": "خیلی ضعیف",
  "1": "ضعیف",
  "1.5": "خیلی کم",
  "2": "کم",
  "2.5": "متوسط رو به پایین",
  "3": "متوسط",
  "3.5": "متوسط رو به بالا",
  "4": "خوب",
  "4.5": "خیلی خوب",
  "5": "عالی",
};

export function qualityLabel(v: number): string {
  return QUALITY_FA[String(v)] ?? "—";
}