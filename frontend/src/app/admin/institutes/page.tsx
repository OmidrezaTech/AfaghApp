"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Empty, Spinner, StatusBadge, Alert } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate } from "@/lib/types";

interface InstituteRow {
  id: number;
  name: string;
  status: string;
  managerName: string | null;
  managerPhone: string | null;
  memberCount: number;
  foundedAt: string | null;
  owners: string[];
  capacity: number | null;
  description: string | null;
  sheba?: string | null;
  ownershipDocUrl: string | null;
  licenseDocUrl: string | null;
  createdAt: string | null;
}

export default function AdminInstitutesPage() {
  const [rows, setRows] = useState<InstituteRow[] | null>(null);
  const [busy, setBusy] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: "",
    sheba: "",
    capacity: "",
    description: "",
    owners: "",
  });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const load = () => {
    api
      .get<InstituteRow[]>("/api/admin/institutes")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(load, []);

  // real-time: عضویت/لغو عضویت اپراتور در موسسه → رفرش فوری لیست
  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener("afagh:institute:invite-accepted", onRefresh);
    window.addEventListener("afagh:institute:invite-rejected", onRefresh);
    window.addEventListener("afagh:staff:refresh", onRefresh);
    return () => {
      window.removeEventListener("afagh:institute:invite-accepted", onRefresh);
      window.removeEventListener("afagh:institute:invite-rejected", onRefresh);
      window.removeEventListener("afagh:staff:refresh", onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = (i: InstituteRow) => {
    setEditingId(i.id);
    setError("");
    setOk("");
    setForm({
      name: i.name,
      sheba: (i as any).sheba ?? "",
      capacity: i.capacity ? String(i.capacity) : "",
      description: i.description ?? "",
      owners: (i.owners ?? []).join("، "),
    });
  };

  const saveEdit = async (id: number) => {
    setError("");
    setOk("");
    try {
      await api.patch(`/api/admin/institutes/${id}`, {
        name: form.name,
        sheba: form.sheba,
        capacity: form.capacity ? parseInt(form.capacity, 10) : null,
        description: form.description,
        owners: form.owners
          .split("،")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setOk("جزئیات موسسه ذخیره شد");
      setEditingId(null);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const setStatus = async (id: number, status: string) => {
    setBusy(id);
    try {
      await api.post(`/api/admin/institutes/${id}/status`, { status });
      load();
    } finally {
      setBusy(0);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="page-title flex items-center gap-2">
        <Icon name="badge" size={22} className="text-accent" />
        مدیریت موسسات
      </h1>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="موسسه‌ای ثبت نشده" />
      ) : (
        <div className="space-y-3">
          {rows.map((i) => (
            <div key={i.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-semibold">{i.name}</span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={i.status} />
                  <span className="text-xs text-muted">#{i.id}</span>
                  <button
                    className="btn-ghost !py-1 text-xs"
                    onClick={() =>
                      editingId === i.id ? setEditingId(null) : openEdit(i)
                    }
                  >
                    <Icon name="pencil" size={13} />
                    {editingId === i.id ? "بستن" : "ویرایش"}
                  </button>
                </span>
              </div>

              {/* فرم ویرایش جزئیات توسط مالک (مثلا پس از تماس با پشتیبانی) */}
              {editingId === i.id && (
                <div className="space-y-3 rounded-xl border border-brand/30 bg-accent/5 p-4">
                  <div className="text-xs font-bold text-accent">
                    ویرایش جزئیات موسسه
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field">
                        <span className="label">نام موسسه</span>
                        <input
                          className="input"
                          value={form.name}
                          onChange={(e) =>
                            setForm({ ...form, name: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div>
                      <label className="field">
                        <span className="label">شماره شبا موسسه</span>
                        <input
                          className="input"
                          dir="ltr"
                          placeholder="IR..."
                          value={form.sheba}
                          onChange={(e) =>
                            setForm({ ...form, sheba: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div>
                      <label className="field">
                        <span className="label">ظرفیت اپراتور</span>
                        <input
                          className="input"
                          dir="ltr"
                          type="number"
                          min={1}
                          value={form.capacity}
                          onChange={(e) =>
                            setForm({ ...form, capacity: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div>
                      <label className="field">
                        <span className="label">
                          اسامی مالکیت (با «،» جدا کنید)
                        </span>
                        <input
                          className="input"
                          value={form.owners}
                          onChange={(e) =>
                            setForm({ ...form, owners: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="field">
                        <span className="label">توضیحات / مشخصات</span>
                        <textarea
                          className="input min-h-[70px]"
                          value={form.description}
                          onChange={(e) =>
                            setForm({ ...form, description: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn-primary flex-1"
                      onClick={() => saveEdit(i.id)}
                    >
                      <Icon name="check" size={15} />
                      ذخیره تغییرات
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => setEditingId(null)}
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}

              <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">مدیر</span>
                  <span className="font-bold">
                    {i.managerName}{" "}
                    <span dir="ltr" className="text-muted">
                      {i.managerPhone}
                    </span>
                  </span>
                </div>
                <div className="flex justify-between border-b border-line/50 py-1">
                  <span className="text-muted">اعضا</span>
                  <span>
                    {i.memberCount.toLocaleString("fa-IR")}
                    {i.capacity
                      ? ` از ${i.capacity.toLocaleString("fa-IR")} ظرفیت`
                      : ""}
                  </span>
                </div>
                {i.foundedAt && (
                  <div className="flex justify-between border-b border-line/50 py-1">
                    <span className="text-muted">تاریخ تاسیس</span>
                    <span>{i.foundedAt}</span>
                  </div>
                )}
                {i.sheba && (
                  <div className="flex justify-between border-b border-line/50 py-1">
                    <span className="text-muted">شبا موسسه</span>
                    <span dir="ltr">{i.sheba}</span>
                  </div>
                )}
                {i.owners?.length > 0 && (
                  <div className="flex justify-between border-b border-line/50 py-1">
                    <span className="text-muted">مالکین</span>
                    <span>{i.owners.join("، ")}</span>
                  </div>
                )}
              </div>

              {i.description && (
                <p className="rounded-xl bg-panel2 p-3 text-xs leading-6 text-muted">
                  {i.description}
                </p>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                {i.ownershipDocUrl && (
                  <a
                    className="btn-ghost !py-1.5"
                    href={fileUrl(i.ownershipDocUrl) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="clip" size={14} />
                    سند مالکیت/اجاره‌نامه
                  </a>
                )}
                {i.licenseDocUrl && (
                  <a
                    className="btn-ghost !py-1.5"
                    href={fileUrl(i.licenseDocUrl) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="badge" size={14} />
                    جواز کسب
                  </a>
                )}
              </div>

              {i.status === "pending" && (
                <div className="flex gap-2">
                  <button
                    className="btn-primary flex-1 !py-2 text-sm"
                    disabled={busy === i.id}
                    onClick={() => setStatus(i.id, "active")}
                  >
                    <Icon name="check" size={16} />
                    تایید موسسه
                  </button>
                  <button
                    className="btn-danger flex-1 !py-2 text-sm"
                    disabled={busy === i.id}
                    onClick={() => setStatus(i.id, "rejected")}
                  >
                    <Icon name="x" size={16} />
                    رد
                  </button>
                </div>
              )}
              {i.status === "active" && (
                <button
                  className="btn-danger w-full !py-2 text-sm"
                  disabled={busy === i.id}
                  onClick={() => setStatus(i.id, "suspended")}
                >
                  تعلیق موسسه
                </button>
              )}
              {i.status === "suspended" && (
                <button
                  className="btn-primary w-full !py-2 text-sm"
                  disabled={busy === i.id}
                  onClick={() => setStatus(i.id, "active")}
                >
                  فعال‌سازی مجدد
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
