"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import { Alert } from "@/components/ui";

/**
 * پاپ‌آپ ثبت شکایت — از دکمه هدر چت باز می‌شود.
 * سیاست چت (غیرقابل‌حذف) حفظ شده و فرم هم جای زیادی نمی‌گیرد.
 */
export default function ComplaintDialog({
  open,
  orderId,
  onClose,
  onDone,
}: {
  open: boolean;
  orderId: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setText("");
      setError("");
    }
  }, [open]);

  const submit = async () => {
    if (text.trim().length < 10) {
      setError("دلیل شکایت را کامل بنویسید (حداقل ۱۰ کاراکتر)");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/complaint`, { reason: text.trim() });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="ثبت شکایت">
      <div className="dialog-body space-y-4">
        <p className="text-xs leading-6 text-muted">
          شکایت شما به پشتیبانی ارجاع می‌شود و پرونده برای داوری باز می‌ماند.
          طرف مقابل می‌تواند یک‌بار دفاعیه بنویسد و سپس رأی نهایی صادر می‌شود.
        </p>

        {error && <Alert>{error}</Alert>}

        <textarea
          aria-label="دلیل شکایت"
          className="input min-h-[130px]"
          placeholder="مشکل را دقیق توضیح دهید: چه اتفاقی افتاده و انتظار داشتید چه شود..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />

        <div className="flex gap-2">
          <button
            className="btn-danger flex-1"
            disabled={busy}
            onClick={submit}
          >
            <Icon name="gavel" size={15} />
            {busy ? "در حال ثبت..." : "ثبت شکایت"}
          </button>
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}