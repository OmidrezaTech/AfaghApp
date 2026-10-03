"use client";

import { useRouter } from "next/navigation";
import { useToasts } from "@/lib/toast";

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
    <div className="pointer-events-none fixed bottom-24 left-4 z-[100] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 md:bottom-6 md:left-6">
      {toasts.map((t) => (
        <button
          key={t.id}
          className={`pointer-events-auto card flex items-stretch overflow-hidden border ${TONE_CLS[t.tone]} text-right shadow-xl transition-all hover:scale-[1.02]`}
          onClick={() => {
            dismiss(t.id);
            if (t.href) router.push(t.href);
          }}
        >
          <div className={`w-1.5 shrink-0 ${TONE_BAR[t.tone]}`} />
          <div className="flex-1 px-3 py-2.5">
            <div className="text-sm font-bold leading-6">{t.title}</div>
            {t.body && <div className="mt-0.5 text-xs leading-5 text-muted">{t.body}</div>}
          </div>
          <span
            className="px-2 pt-2 text-xs text-muted hover:text-white"
            onClick={(e) => {
              e.stopPropagation();
              dismiss(t.id);
            }}
          >
            ✕
          </span>
        </button>
      ))}
    </div>
  );
}
