"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate } from "@/lib/types";

interface StaffRow {
  id: number;
  phone: string;
  fullName: string;
  role: "support" | "admin";
  status: string;
  createdAt: string | null;
  permissions: Record<string, boolean> | null;
}

const PERMS: { key: string; label: string }[] = [
  { key: "users", label: "مشاهده کاربران" },
  { key: "orders", label: "مشاهده سفارش‌ها" },
  { key: "finance", label: "بخش مالی" },
  { key: "services", label: "مدیریت نرخنامه" },
  { key: "support", label: "چت پشتیبانی" },
  { key: "complaints", label: "داوری شکایات" },
  { key: "settings", label: "تنظیمات سیستم" },
];

export default function AdminStaff() {
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [form, setForm] = useState({
    phone: "",
    fullName: "",
    role: "support" as "support" | "admin",
  });
  const [permDraft, setPermDraft] = useState<Record<string, boolean>>({
    support: true,
    tickets: true,
    users: false,
    orders: false,
    finance: false,
    services: false,
    complaints: false,
    settings: false,
  });
  const [editId, setEditId] = useState<number | null>(null);

  const load = () =>
    api
      .get<StaffRow[]>("/api/admin/staff")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    setError("");
    setOk("");
    try {
      await api.post("/api/admin/staff", {
        phone: form.phone,
        fullName: form.fullName,
        role: form.role,
        permissions: form.role === "support" ? permDraft : undefined,
      });
      setOk(
        form.role === "admin"
          ? "حساب مالک ساخته شد - ورود با شماره + کد تایید"
          : "حساب پشتیبان ساخته شد - ورود با شماره + کد تایید",
      );
      setForm({ phone: "", fullName: "", role: "support" });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const savePerms = async (id: number, perms: Record<string, boolean>) => {
    setError("");
    try {
      await api.post(`/api/admin/staff/${id}/permissions`, {
        permissions: perms,
      });
      setOk("دسترسی‌ها ذخیره شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title ">حساب‌های کارمندی</h1>
        <Link href="/admin/users" className="btn-ghost text-sm">
          → کاربران
        </Link>
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* ایجاد حساب جدید */}
      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">ایجاد حساب کارمندی جدید</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="field">
              <span className="label">نوع حساب</span>
              <select
                className="input"
                value={form.role}
                onChange={(e) =>
                  setForm({
                    ...form,
                    role: e.target.value as "support" | "admin",
                  })
                }
              >
                <option value="support">پشتیبانی</option>
                <option value="admin">مالک (دسترسی کامل)</option>
              </select>
            </label>
          </div>
          <div>
            <label className="field">
              <span className="label">نام و نام خانوادگی</span>
              <input
                className="input"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </label>
          </div>
          <div>
            <label className="field">
              <span className="label">شماره موبایل (ورود با OTP)</span>
              <input
                className="input"
                dir="ltr"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </label>
          </div>
        </div>

        {/* دسترسی‌ها فقط برای پشتیبان */}
        {form.role === "support" && (
          <div className="rounded-xl border border-line p-3">
            <div className="mb-2 text-xs font-bold text-muted">
              دسترسی‌های پشتیبان
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PERMS.map((p) => (
                <label
                  key={p.key}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={!!permDraft[p.key]}
                    onChange={(e) =>
                      setPermDraft({ ...permDraft, [p.key]: e.target.checked })
                    }
                  />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
        )}

        <button
          className="btn-primary w-full"
          disabled={!form.phone.trim() || !form.fullName.trim()}
          onClick={create}
        >
          <Icon name="plus" size={15} />
          ایجاد حساب
        </button>
      </div>

      {/* لیست حساب‌ها */}
      <div className="card divide-y divide-line">
        {rows.map((s) => (
          <div key={s.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold">
                  {s.fullName}
                  <span className="badge bg-accent/10 text-accent">
                    {s.role === "admin" ? "مالک" : "پشتیبان"}
                  </span>
                  <StatusBadge status={s.status} />
                </div>
                <div className="mt-1 text-xs text-muted" dir="ltr">
                  {s.phone} · عضویت: {faDate(s.createdAt)}
                </div>
              </div>
              {s.role === "support" && (
                <button
                  className="btn-ghost text-xs"
                  onClick={() => {
                    setEditId(editId === s.id ? null : s.id);
                    if (s.permissions)
                      setPermDraft({ ...permDraft, ...s.permissions });
                  }}
                >
                  <Icon name="gear" size={15} /> دسترسی‌ها
                </button>
              )}
            </div>

            {s.role === "support" && s.permissions && editId !== s.id && (
              <div className="mt-2 flex flex-wrap gap-1">
                {PERMS.filter((p) => s.permissions?.[p.key]).map((p) => (
                  <span
                    key={p.key}
                    className="badge bg-success/10 text-success"
                  >
                    {p.label}
                  </span>
                ))}
                {PERMS.every((p) => !s.permissions?.[p.key]) && (
                  <span className="text-xs text-muted">بدون دسترسی خاص</span>
                )}
              </div>
            )}

            {editId === s.id && (
              <div className="mt-3 space-y-3 rounded-xl border border-brand/40 p-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PERMS.map((p) => (
                    <label
                      key={p.key}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={!!permDraft[p.key]}
                        onChange={(e) =>
                          setPermDraft({
                            ...permDraft,
                            [p.key]: e.target.checked,
                          })
                        }
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn-primary flex-1"
                    onClick={() => {
                      savePerms(s.id, permDraft);
                      setEditId(null);
                    }}
                  >
                    ذخیره دسترسی‌ها
                  </button>
                  <button className="btn-ghost" onClick={() => setEditId(null)}>
                    انصراف
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <p className="p-6 text-center text-sm text-muted">حسابی وجود ندارد</p>
        )}
      </div>
    </div>
  );
}
