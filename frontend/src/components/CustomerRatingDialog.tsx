"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Dialog from "@/components/Dialog";
import { StarPicker, qualityLabel } from "@/components/Stars";
import { Alert } from "@/components/ui";

/**
 * پاپ‌آپ «امتیاز اپراتور به مشتری».
 * فقط پس از پایان سفارش و فقط یک‌بار قابل ثبت است؛ نتیجه به‌صورت پیام
 * در گفتگوی سفارش ثبت می‌شود و روی میانگین امتیاز مشتری اثر می‌گذارد.
 * ستاره‌ها نیم‌امتیاز (۳٫۵) را هم می‌پذیرند.
 */
export default function CustomerRatingDialog({
  open,
  orderId,
  customerName,
  onClose,
  onDone,
}: {
  open: boolean;
  orderId: number;
  customerName?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setRating(5);
      setComment("");
      setError("");
    }
  }, [open]);

  const submit = async () => {
    if (rating < 0.5) return setError("لطفاً امتیاز بدهید");
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/customer-rating`, {
        rating,
        comment: comment.trim(),
      });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={customerName ? `امتیاز به ${customerName}` : "امتیاز به مشتری"}
      className="max-w-md"
    >
      <div className="dialog-body space-y-5 text-center">
        <p className="text-xs leading-6 text-muted">
          همکاری با این مشتری چطور بود؟ امتیاز شما در پروفایل ایشان نمایش داده
          می‌شود و فقط یک‌بار قابل ثبت است.
        </p>

        <div className="space-y-2">
          <StarPicker value={rating} onChange={setRating} />
          <div className="text-sm font-bold text-warn" dir="ltr">
            {rating.toFixed(1)} — {qualityLabel(rating)}
          </div>
          <p className="text-[10px] text-muted">
            برای دادن نیم‌امتیاز، روی نیمه چپ هر ستاره کلیک کنید
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        <div className="space-y-2 text-right">
          <label className="field">
            <span className="label">نظر شما (اختیاری)</span>
            <textarea
              aria-label="نظر شما درباره مشتری"
              className="input min-h-[90px]"
              placeholder="مثلاً: مدارک کامل و به‌موقع ارسال شد، همکاری خوبی بود..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
        </div>

        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy} onClick={submit}>
            {busy ? "در حال ثبت..." : "ثبت امتیاز"}
          </button>
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}