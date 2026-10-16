"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, PageHeader, Spinner } from "@/components/ui";
import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import type { DepositCard } from "@/lib/types";

const EMPTY_FORM = {
  title: "",
  cardNumber: "",
  holder: "",
  sheba: "",
  bankName: "",
  note: "",
  isActive: true,
  sortOrder: 0,
};

type FormState = typeof EMPTY_FORM;

/**
 * مدیریت کارت‌های واریز کیف پول.
 * چند کارت مستقل نگه‌داری می‌شود تا اگر یکی به مشکل بخورد، واریز روی بقیه انجام شود.
 */
export default function AdminDepositCards() {
  const [cards, setCards] = useState<DepositCard[] | null>(null);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [ok, setOk] = useState("");
  const [editing, setEditing] = useState<DepositCard | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api
      .get<DepositCard[]>("/api/deposit-cards/admin/all")
      .then(setCards)
      .catch((e) => {
        setError(e.message);
        setCards([]);
      });
  }, []);

  useEffect(load, [load]);

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 3000);
  };

  const openNew = () => {
    setForm(EMPTY_FORM);
    setDialogError("");
    setEditing("new");
  };

  const openEdit = (c: DepositCard) => {
    setDialogError("");
    setForm({
      title: c.title,
      cardNumber: c.cardNumber,
      holder: c.holder,
      sheba: c.sheba ?? "",
      bankName: c.bankName ?? "",
      note: c.note ?? "",
      isActive: c.isActive,
      sortOrder: c.sortOrder,
    });
    setEditing(c);
  };

  const save = async () => {
    if (!form.title.trim()) {
      setDialogError("عنوان کارت را وارد کنید");
      return;
    }
    if (!/^\d{16}$/.test(form.cardNumber)) {
      setDialogError("شماره کارت باید دقیقاً ۱۶ رقم باشد");
      return;
    }
    if (!form.holder.trim()) {
      setDialogError("نام صاحب کارت را وارد کنید");
      return;
    }
    if (form.sheba && !/^IR\d{24}$/.test(form.sheba)) {
      setDialogError("شماره شبا باید با IR و ۲۴ رقم وارد شود");
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      if (editing === "new") {
        await api.post("/api/deposit-cards/admin", form);
        flash("کارت جدید اضافه شد");
      } else if (editing) {
        await api.patch(`/api/deposit-cards/admin/${editing.id}`, form);
        flash("کارت ویرایش شد");
      }
      setEditing(null);
      load();
    } catch (e: any) {
      setDialogError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: DepositCard) => {
    setError("");
    try {
      await api.patch(`/api/deposit-cards/admin/${c.id}`, {
        title: c.title,
        cardNumber: c.cardNumber,
        holder: c.holder,
        sheba: c.sheba,
        bankName: c.bankName,
        note: c.note,
        isActive: !c.isActive,
        sortOrder: c.sortOrder,
      });
      flash(c.isActive ? "کارت غیرفعال شد" : "کارت فعال شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (c: DepositCard) => {
    if (
      !confirm(
        `کارت «${c.title}» (${c.maskedNumber}) حذف شود؟\nدرخواست‌های شارژ قبلی دست‌نخورده می‌مانند.`,
      )
    )
      return;
    setError("");
    try {
      await api.del(`/api/deposit-cards/admin/${c.id}`);
      flash("کارت حذف شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash("کپی شد ✓");
    } catch {
      setError("کپی در این مرورگر ممکن نیست");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="کارت‌های واریز کیف پول"
        description="هر کارت مشخصات و وضعیت خودش را دارد؛ فقط کارت‌های فعال به کاربران نمایش داده می‌شود."
        actions={
          <button className="btn-primary" onClick={openNew}>
            <Icon name="plus" size={16} />
            افزودن کارت
          </button>
        }
      />

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      <Alert tone="info">
        برای اطمینان از واریز، چند کارت داشته باشید؛ اگر کارتی به مشکل خورد آن را
        غیرفعال کنید تا کاربران کارت بعدی را ببینند. حذف کارت، درخواست‌های شارژ
        قبلی را تغییر نمی‌دهد.
      </Alert>

      {cards === null ? (
        <Spinner />
      ) : cards.length === 0 ? (
        <Empty
          icon="card"
          title="هنوز کارتی ثبت نشده"
          text="برای شارژ کیف پول، حداقل یک کارت واریز اضافه کنید."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <div
              key={c.id}
              className={`card space-y-3 p-4 ${
                c.isActive ? "" : "opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon name="card" size={16} className="text-accent" />
                    <span className="truncate font-bold">{c.title}</span>
                  </div>
                  {c.bankName && (
                    <div className="mt-0.5 text-[11px] text-muted">
                      {c.bankName}
                    </div>
                  )}
                </div>
                <span
                  className={`badge shrink-0 ${
                    c.isActive
                      ? "bg-success/10 text-success"
                      : "bg-line text-muted"
                  }`}
                >
                  {c.isActive ? "فعال" : "غیرفعال"}
                </span>
              </div>

              {/* شماره کارت — قابل کپی */}
              <button
                type="button"
                onClick={() => copy(c.cardNumber)}
                className="group flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-panel2/40 px-3 py-2 text-left transition-colors hover:border-brand"
                title="کپی شماره کارت"
              >
                <span
                  className="font-semibold tracking-widest"
                  dir="ltr"
                >
                  {c.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 ")}
                </span>
                <Icon
                  name="clip"
                  size={13}
                  className="shrink-0 text-muted group-hover:text-accent"
                />
              </button>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">صاحب کارت</span>
                  <span className="font-semibold">{c.holder}</span>
                </div>
                {c.sheba && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">شبا</span>
                    <span dir="ltr">{c.sheba}</span>
                  </div>
                )}
                {c.note && (
                  <p className="rounded-md bg-warn/5 p-2 text-[10px] leading-5 text-warn">
                    {c.note}
                  </p>
                )}
              </div>

              <div className="flex gap-1.5 border-t border-line pt-3">
                <button
                  className="btn-ghost !px-2.5 !py-1.5 text-[11px]"
                  onClick={() => openEdit(c)}
                >
                  <Icon name="pencil" size={12} /> ویرایش
                </button>
                <button
                  className="btn-ghost !px-2.5 !py-1.5 text-[11px]"
                  onClick={() => toggleActive(c)}
                >
                  <Icon name={c.isActive ? "x" : "check"} size={12} />
                  {c.isActive ? "غیرفعال" : "فعال"}
                </button>
                <button
                  className="btn-danger !px-2.5 !py-1.5 text-[11px] mr-auto"
                  onClick={() => remove(c)}
                >
                  <Icon name="trash" size={12} /> حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* فرم افزودن/ویرایش */}
      <Dialog
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          setDialogError("");
        }}
        title={editing === "new" ? "افزودن کارت واریز" : "ویرایش کارت واریز"}
      >
        <div className="dialog-body space-y-3">
          {dialogError && <Alert>{dialogError}</Alert>}
          <Field
            label="عنوان کارت"
            hint="مثلاً «کارت اصلی» یا «کارت پشتیبان»"
            value={form.title}
            onChange={(v) => setForm({ ...form, title: v })}
          />
          <Field
            label="شماره کارت"
            hint="۱۶ رقم، بدون فاصله"
            value={form.cardNumber}
            onChange={(v) =>
              setForm({ ...form, cardNumber: v.replace(/[^\d]/g, "") })
            }
            ltr
            inputMode="numeric"
            maxLength={16}
          />
          <Field
            label="نام صاحب کارت"
            value={form.holder}
            onChange={(v) => setForm({ ...form, holder: v })}
          />
          <Field
            label="نام بانک"
            hint="اختیاری"
            value={form.bankName}
            onChange={(v) => setForm({ ...form, bankName: v })}
          />
          <Field
            label="شماره شبا"
            hint="اختیاری — IR + ۲۴ رقم"
            value={form.sheba}
            onChange={(v) =>
              setForm({
                ...form,
                sheba: v.toUpperCase().replace(/\s/g, ""),
              })
            }
            ltr
          />
          <Field
            label="توضیح برای کاربر"
            hint="اختیاری — مثلاً «برای واریز بیش از ۱۰ میلیون»"
            value={form.note}
            onChange={(v) => setForm({ ...form, note: v })}
          />

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line p-3 text-sm">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm({ ...form, isActive: e.target.checked })
              }
            />
            کارت فعال باشد و به کاربران نمایش داده شود
          </label>

          <div className="flex gap-2 pt-1">
            <button
              className="btn-primary flex-1"
              disabled={saving}
              onClick={save}
            >
              <Icon name="check" size={15} />
              ذخیره
            </button>
            <button
              className="btn-ghost"
              onClick={() => setEditing(null)}
            >
              انصراف
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  ltr,
  inputMode,
  maxLength,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  ltr?: boolean;
  inputMode?: "numeric" | "text";
  maxLength?: number;
}) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      <input
        className="input"
        dir={ltr ? "ltr" : undefined}
        inputMode={inputMode}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="text-[10px] text-muted">{hint}</span>}
    </label>
  );
}
