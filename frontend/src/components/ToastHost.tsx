"use client";

import { useRouter } from "next/navigation";
import { useToasts } from "@/lib/toast";
import Icon from "@/components/Icon";

const TONE_CLS: Record<string, string> = {
  info: "border-accent/50 bg-panel",
  success: "border-success/50 bg-panel",
  warn: "border-warn/50 bg-panel",
  danger: "border-danger/50 bg-panel",
};

const TONE_BAR: Record<string, string> = {
  info: "bg-accent",
  success: "bg-success",
  warn: "bg-warn",
  danger: "bg-danger",
};

/** توست‌های نوتیفیکیشن - بالا سمت چپ (RTL: پایین سمت چپ هم مناسب است) */
export default function ToastHost() {
  const router = useRouter();
  const { toasts, dismiss } = useToasts();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-24 left-4 z-[100] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 lg:bottom-6 lg:left-6"
      aria-label="اعلان‌ها"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto card !p-0 flex items-stretch overflow-hidden border ${TONE_CLS[t.tone]} text-right shadow-soft animate-slide-down`}
        >
          <div className={`w-0.5 shrink-0 ${TONE_BAR[t.tone]}`} />
          <button
            type="button"
            className="min-w-0 flex-1 px-3 py-3 text-right"
            onClick={() => {
              dismiss(t.id);
              if (t.href) router.push(t.href);
            }}
          >
            <div className="text-xs font-medium leading-6">{t.title}</div>
            {t.body && (
              <div className="mt-0.5 text-xs leading-5 text-muted">
                {t.body}
              </div>
            )}
          </button>
          <button
            type="button"
            aria-label="بستن اعلان"
            className="btn-quiet btn-icon m-1"
            onClick={() => dismiss(t.id)}
          >
            <Icon name="x" size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
