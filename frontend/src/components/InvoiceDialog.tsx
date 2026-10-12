"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import { Alert, Spinner } from "@/components/ui";
import { money } from "@/lib/types";

interface ServiceItem {
  id: number;
  name: string;
  basePrice: number;
}
interface ServiceType {
  id: number;
  name: string;
  items: ServiceItem[];
}

/**
 * پاپ‌آپ صدور فاکتور.
 * از نوار سنجاق چت باز می‌شود و داخل Dialog باز می‌ماند تا فضای کمی در چت
 * اشغال نشود.
 */
export default function InvoiceDialog({
  open,
  orderId,
  onClose,
  onIssued,
}: {
  open: boolean;
  orderId: number;
  onClose: () => void;
  onIssued: () => void;
}) {
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  const [picked, setPicked] = useState<{ serviceItemId: number; note: string }[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // با هر باز شدن، فرم از نو شروع می‌شود
  useEffect(() => {
    if (!open) return;
    setPicked([]);
    setNote("");
    setError("");
    setTypes(null);
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then(setTypes)
      .catch((e) => {
        setError(e.message);
        setTypes([]);
      });
  }, [open]);

  const allItems = (types ?? []).flatMap((t) => t.items);

  const toggle = (id: number) =>
    setPicked((prev) =>
      prev.some((p) => p.serviceItemId === id)
        ? prev.filter((p) => p.serviceItemId !== id)
        : [...prev, { serviceItemId: id, note: "" }],
    );

  const total = picked.reduce((sum, p) => {
    const found = allItems.find((a) => a.id === p.serviceItemId);
    return sum + (found?.basePrice ?? 0);
  }, 0);

  const submit = async () => {
    if (picked.length === 0) return setError("حداقل یک زیرخدمت انتخاب کنید");
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/invoice`, {
        items: picked.map((p) => ({
          serviceItemId: p.serviceItemId,
          note: p.note,
        })),
        note,
      });
      onIssued();
      onClose();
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
      title="صدور فاکتور"
      className="max-w-xl"
    >
      <div className="dialog-body space-y-4">
        <p className="text-xs leading-6 text-muted">
          زیرخدمت‌های موردنظر را از نرخنامه انتخاب کنید. مبلغ فاکتور از قیمت
          زیرخدمت‌ها محاسبه می‌شود و فاکتور به‌صورت پیام در گفتگوی سفارش ثبت
          می‌شود.
        </p>

        {error && <Alert>{error}</Alert>}

        {/* انتخاب زیرخدمت */}
        {types === null ? (
          <Spinner label="در حال بارگذاری نرخنامه..." />
        ) : types.length === 0 ? (
          <Alert tone="warn">زیرخدمتی در نرخنامه ثبت نشده است.</Alert>
        ) : (
          <div className="nav-scroll max-h-56 space-y-3 overflow-y-auto rounded-xl border border-line p-3">
            {types.map((t) => (
              <div key={t.id}>
                <div className="mb-1.5 text-[11px] font-bold text-muted">
                  {t.name}
                </div>
                <div className="flex flex-wrap gap-2">
                  {t.items.map((si) => {
                    const active = picked.some(
                      (p) => p.serviceItemId === si.id,
                    );
                    return (
                      <button
                        key={si.id}
                        type="button"
                        onClick={() => toggle(si.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                          active
                            ? "border-brand bg-accent/15 font-bold text-accent"
                            : "border-line text-muted hover:border-muted"
                        }`}
                      >
                        {si.name} · {money(si.basePrice)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* توضیح هر ردیف */}
        {picked.length > 0 && (
          <div className="space-y-2">
            {picked.map((p) => {
              const found = allItems.find((a) => a.id === p.serviceItemId);
              return (
                <div
                  key={p.serviceItemId}
                  className="rounded-xl border border-brand/40 bg-accent/5 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold">{found?.name}</span>
                    <span className="whitespace-nowrap text-warn">
                      {money(found?.basePrice ?? 0)}
                    </span>
                  </div>
                  <input
                    aria-label={`توضیح ${found?.name ?? ""}`}
                    className="input !py-2 text-sm"
                    placeholder="توضیح این زیرخدمت (اختیاری)"
                    value={p.note}
                    onChange={(e) =>
                      setPicked((prev) =>
                        prev.map((x) =>
                          x.serviceItemId === p.serviceItemId
                            ? { ...x, note: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
        )}

        <input
          aria-label="یادداشت فاکتور"
          className="input"
          placeholder="یادداشت فاکتور (اختیاری)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {/* جمع و اقدام */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-panel pt-3">
          <span className="text-sm text-muted">
            {picked.length.toLocaleString("fa-IR")} زیرخدمت
          </span>
          <span className="font-bold">
            جمع کل: {money(total)}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            className="btn-primary flex-1"
            disabled={busy || picked.length === 0}
            onClick={submit}
          >
            <Icon name="check" size={15} />
            {busy ? "در حال صدور..." : "صدور فاکتور"}
          </button>
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}