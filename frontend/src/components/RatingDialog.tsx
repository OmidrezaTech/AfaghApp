"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Dialog from "@/components/Dialog";
import { StarPicker, qualityLabel } from "@/components/Stars";
import { Alert } from "@/components/ui";

/**
 * پاپ‌آپ «تایید کار و امتیاز مشتری به اپراتور».
 * با تایید، وجه آزاد و نظر به‌صورت پیام در گفتگوی سفارش ثبت می‌شود.
 * ستاره‌ها نیم‌امتیاز (۳٫۵) را هم می‌پذیرند.
 */
export default function RatingDialog({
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
      await api.post(`/api/orders/${orderId}/complete`, {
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
      title="تایید کار و امتیاز"
      className="max-w-md"
    >
      <div className="dialog-body space-y-5 text-center">
        <p className="text-xs leading-6 text-muted">
          کار تحویل گرفته شد؟ با تایید شما وجه این سفارش آزاد می‌شود و امتیاز
          شما برای اپراتور ثبت می‌شود.
        </p>

        {/* ستاره‌های طلایی با پشتیبانی نیم‌امتیاز */}
        <div className="space-y-2">
          <StarPicker value={rating} onChange={setRating} />
          <div className="text-sm font-bold text-warn" dir="ltr">
            {rating.toFixed(1)} — {qualityLabel(rating)}
          </div>
          <p className="text-[12px] text-muted">
            برای دادن نیم‌امتیاز، روی نیمه چپ هر ستاره کلیک کنید
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        {/* پیام اختیاری */}
        <div className="space-y-2 text-right">
          <label className="field">
            <span className="label">پیام شما (اختیاری)</span>
            <textarea
              aria-label="پیام نظر شما"
              className="input min-h-[90px]"
              placeholder="تجربه‌تان از کیفیت و سرعت انجام کار را بنویسید..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
        </div>

        <div className="flex gap-2">
          <button
            className="btn-primary flex-1"
            disabled={busy}
            onClick={submit}
          >
            {busy ? "در حال ثبت..." : "تایید و ثبت امتیاز"}
          </button>
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}