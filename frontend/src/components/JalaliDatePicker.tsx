"use client";

import DatePicker, { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import Icon from "@/components/Icon";

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** ارقام فارسی → انگلیسی */
export function toEnDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
}

interface Props {
  /** مقدار شمسی به شکل 1404/07/01 (خالی = بدون انتخاب) */
  value: string;
  onChange: (jalali: string) => void;
  placeholder?: string;
  clearable?: boolean;
}

/** رشته شمسی 1404/07/01 → DateObject تقویم پارسی */
function parseJalali(j: string): DateObject | undefined {
  const s = toEnDigits(j).trim().replace(/[-.]/g, "/");
  const m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return undefined;
  try {
    return new DateObject({
      calendar: persian,
      year: +m[1],
      month: +m[2],
      day: +m[3],
    });
  } catch {
    return undefined;
  }
}

/** تاریخ شمسی YYYY/MM/DD → میلادی ISO (YYYY-MM-DD) برای فیلتر سمت سرور */
export function jalaliToIso(j: string): string {
  const o = parseJalali(j);
  if (!o) return "";
  const d = o.toDate();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function JalaliDatePicker({
  value,
  onChange,
  placeholder = "انتخاب تاریخ",
  clearable = false,
}: Props) {
  return (
    <div className="relative">
      <DatePicker
        containerClassName="w-full"
        className="afagh-calendar"
        render={(display, openCalendar) => (
          <input
            className="input cursor-pointer"
            aria-label={placeholder}
            aria-haspopup="dialog"
            readOnly
            value={display}
            placeholder={placeholder}
            onClick={openCalendar}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openCalendar();
              }
            }}
          />
        )}
        // null (نه undefined) تا کتابخانه مقدار اولیه نگیرد؛ onOpenPickNewDate=false
        // تا با باز شدن تقویم، امروز خودکار انتخاب و فیلتر فعال نشود
        value={parseJalali(value) ?? null}
        onOpenPickNewDate={false}
        onChange={(d) => {
          if (!d) return onChange("");
          const o = Array.isArray(d) ? d[0] : d;
          onChange(
            `${o.year}/${String(o.month.number).padStart(2, "0")}/${String(o.day).padStart(2, "0")}`,
          );
        }}
        calendar={persian}
        locale={persian_fa}
        calendarPosition="bottom-right"
        editable={false}
        inputClass="input cursor-pointer"
        placeholder={placeholder}
      />
      {clearable && value && (
        <button
          type="button"
          className="absolute left-2 top-1/2 -translate-y-1/2 text-muted hover:text-danger"
          onClick={() => onChange("")}
          title="پاک کردن"
          aria-label="پاک کردن تاریخ"
        >
          <Icon name="x" size={15} />
        </button>
      )}
    </div>
  );
}
