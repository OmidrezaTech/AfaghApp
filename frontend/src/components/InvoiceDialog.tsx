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
interface Picked {
  serviceItemId: number;
  quantity: number;
  note: string;
}
interface ExistingInvoice {
  id: number;
  amount: number;
  note: string;
  status: string;
  items: {
    id: number;
    serviceItemId: number | null;
    title: string;
    quantity: number;
    unitPrice: number;
    total: number;
    note: string;
  }[];
}

/**
 * پاپ‌آپ صدور/ویرایش فاکتور.
 * از نوار سنجاق چت باز می‌شود و داخل Dialog باز می‌ماند تا فضای کمی در چت
 * اشغال نشود. فاکتور پرداخت‌نشده ویرایش یا مرجوع می‌شود؛ پس از پرداخت، فرم
 * برای صدور فاکتور مرحله بعدی خالی باز می‌شود.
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
  const [picked, setPicked] = useState<Picked[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<ExistingInvoice | null>(null);

  const isEdit = existing?.status === "issued";

  // با هر باز شدن، فرم از نو شروع می‌شود و فاکتور فعلی (اگر هست) بارگذاری می‌شود
  useEffect(() => {
    if (!open) return;
    setPicked([]);
    setNote("");
    setError("");
    setExisting(null);
    setTypes(null);
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then(setTypes)
      .catch((e) => {
        setError(e.message);
        setTypes([]);
      });
    api
      .get<ExistingInvoice | null>(`/api/orders/${orderId}/invoice`)
      .then((inv) => {
        if (!inv) return;
        setExisting(inv);
        if (inv.status === "issued") {
          setNote(inv.note ?? "");
          setPicked(
            (inv.items ?? []).map((it) => ({
              serviceItemId: it.serviceItemId ?? -1,
              quantity: it.quantity || 1,
              note: it.note ?? "",
            })),
          );
        }
      })
      .catch(() => {
        /* فاکتوری وجود ندارد → حالت صدور */
      });
  }, [open, orderId]);

  const allItems = (types ?? []).flatMap((t) => t.items);

  const toggle = (id: number) =>
    setPicked((prev) =>
      prev.some((p) => p.serviceItemId === id)
        ? prev.filter((p) => p.serviceItemId !== id)
        : [...prev, { serviceItemId: id, quantity: 1, note: "" }],
    );

  const setQty = (id: number, quantity: number) =>
    setPicked((prev) =>
      prev.map((p) =>
        p.serviceItemId === id
          ? { ...p, quantity: Math.min(99, Math.max(1, quantity || 1)) }
          : p,
      ),
    );

  const setItemNote = (id: number, value: string) =>
    setPicked((prev) =>
      prev.map((p) => (p.serviceItemId === id ? { ...p, note: value } : p)),
    );

  const total = picked.reduce((sum, p) => {
    const found = allItems.find((a) => a.id === p.serviceItemId);
    return sum + (found?.basePrice ?? 0) * p.quantity;
  }, 0);

  const submit = async () => {
    if (picked.length === 0) return setError("حداقل یک زیرخدمت انتخاب کنید");
    setBusy(true);
    setError("");
    const body = {
      items: picked.map((p) => ({
        serviceItemId: p.serviceItemId,
        quantity: p.quantity,
        note: p.note,
      })),
      note,
    };
    try {
      if (isEdit) {
        await api.put(`/api/orders/${orderId}/invoice`, body);
      } else {
        await api.post(`/api/orders/${orderId}/invoice`, body);
      }
      window.dispatchEvent(
        new CustomEvent("afagh:invoice:changed", { detail: { orderId } }),
      );
      onIssued();
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const returnInvoice = async () => {
    if (!window.confirm("فاکتور پرداخت‌نشده مرجوع شود؟")) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/invoice/cancel`);
      window.dispatchEvent(
        new CustomEvent("afagh:invoice:changed", { detail: { orderId } }),
      );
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
      title={isEdit ? "ویرایش فاکتور" : "صدور فاکتور جدید"}
      className="max-w-xl"
    >
      <div className="dialog-body space-y-4">
        <p className="text-xs leading-6 text-muted">
          {isEdit
            ? "تا زمان پرداخت می‌توانید این فاکتور را ویرایش یا مرجوع کنید. پس از پرداخت، فاکتور قفل می‌شود و امکان صدور فاکتور بعدی فعال خواهد شد."
            : existing?.status === "paid"
              ? "فاکتور قبلی پرداخت شده است. اقلام مرحله بعدی کار را انتخاب کنید؛ مبلغ این فاکتور جداگانه به پرداخت‌های قبلی اضافه می‌شود."
              : "زیرخدمت‌های موردنظر را از نرخنامه انتخاب کنید و تعداد هر کدام را مشخص کنید. مبلغ فاکتور از قیمت زیرخدمت‌ها محاسبه می‌شود و در گفتگوی سفارش ثبت می‌شود."}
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
                <div className="mb-1.5 text-[13px] font-bold text-muted">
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
                  <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold">{found?.name}</span>
                    <span className="whitespace-nowrap text-warn">
                      {money((found?.basePrice ?? 0) * p.quantity)}
                    </span>
                  </div>

                  {/* تعداد + جمع همان ردیف */}
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-[13px] text-muted">تعداد</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="btn-ghost !h-7 !w-7 !p-0"
                        aria-label={`کاهش تعداد ${found?.name ?? ""}`}
                        disabled={p.quantity <= 1}
                        onClick={() => setQty(p.serviceItemId, p.quantity - 1)}
                      >
                        <Icon name="minus" size={13} />
                      </button>
                      <input
                        className="input !w-14 !px-1 !py-0.5 text-center text-sm"
                        dir="ltr"
                        inputMode="numeric"
                        aria-label={`تعداد ${found?.name ?? ""}`}
                        value={p.quantity}
                        onChange={(e) =>
                          setQty(
                            p.serviceItemId,
                            parseInt(e.target.value, 10) || 1,
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn-ghost !h-7 !w-7 !p-0"
                        aria-label={`افزایش تعداد ${found?.name ?? ""}`}
                        disabled={p.quantity >= 99}
                        onClick={() => setQty(p.serviceItemId, p.quantity + 1)}
                      >
                        <Icon name="plus" size={13} />
                      </button>
                    </div>
                    <span className="text-[13px] text-muted">
                      واحدی {money(found?.basePrice ?? 0)}
                    </span>
                  </div>

                  <input
                    aria-label={`توضیح ${found?.name ?? ""}`}
                    className="input !py-2 text-sm"
                    placeholder="توضیح این زیرخدمت (اختیاری)"
                    value={p.note}
                    onChange={(e) => setItemNote(p.serviceItemId, e.target.value)}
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
            {picked.length.toLocaleString("fa-IR")} زیرخدمت ·{" "}
            {picked.reduce((s, p) => s + p.quantity, 0).toLocaleString("fa-IR")} مورد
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
            {busy
              ? "در حال ذخیره..."
              : isEdit
                ? "ذخیره تغییرات فاکتور"
                : "صدور فاکتور جدید"}
          </button>
          {isEdit && (
            <button
              className="btn-danger"
              disabled={busy}
              onClick={returnInvoice}
            >
              مرجوع‌کردن فاکتور
            </button>
          )}
          <button className="btn-ghost" onClick={onClose}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}
