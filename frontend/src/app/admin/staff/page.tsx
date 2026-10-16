"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import PermissionPicker, {
  usePermCatalog,
} from "@/components/PermissionPicker";
import type { PermCatalog } from "@/components/PermissionPicker";
import { faDate } from "@/lib/types";
import { useAuth } from "@/lib/store";

interface StaffStats {
  messagesSent: number;
  complaintsResolved: number;
  disputesDecided: number;
  permissions: number;
  totalPossible: number;
}

interface StaffRow {
  id: number;
  phone: string;
  fullName: string;
  role: "support" | "admin";
  roleLabel: string;
  status: string;
  email?: string | null;
  isOnline: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  permissions: Record<string, boolean> | null;
  effectivePermissions: Record<string, boolean>;
  permissionCount: number;
  stats?: StaffStats;
}

const ROLE_OPTIONS = [
  { value: "support", label: "کارمند", hint: "فقط بخش‌هایی که به او می‌دهید" },
  { value: "admin", label: "مالک (مدیر کل)", hint: "دسترسی کامل به همه بخش‌ها" },
];

/** دسترسی‌هایی که کارمندِ غیرمالک خودش ندارد و پسنده نمی‌تواند بدهد. */
function useLockedKeys(catalog: PermCatalog | null, role: string): string[] {
  const { user } = useAuth();
  return useMemo(() => {
    if (!catalog) return [];
    // مالک محدودیتی ندارد
    if (user?.role === "admin") return [];
    const mine = (user?.permissions ?? {}) as Record<string, boolean>;
    return catalog.allKeys.filter((k) => !mine[k]);
  }, [catalog, user]);
}

export default function AdminStaff() {
  const { catalog, loading: catLoading, error: catError } = usePermCatalog();
  const { user } = useAuth();
  const isOwner = user?.role === "admin";

  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    phone: "",
    fullName: "",
    role: "support" as "support" | "admin",
  });
  const [permDraft, setPermDraft] = useState<Record<string, boolean>>({
    chats: true,
    orders: true,
  });

  // انتخاب کارمند برای «جزئیات» یا «ویرایش»
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<StaffRow | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({
    fullName: "",
    phone: "",
    role: "support",
    status: "active",
  });
  const [editError, setEditError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<StaffRow | null>(null);

  const lockedForNew = useLockedKeys(catalog, form.role);
  const lockedForEdit = useLockedKeys(catalog, "support");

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

  const flash = (msg: string) => {
    setOk(msg);
    setError("");
    window.setTimeout(() => setOk(""), 5000);
  };

  // ---------- ساخت کارمند ----------
  const create = async () => {
    setError("");
    setBusy(true);
    try {
      await api.post("/api/admin/staff", {
        phone: form.phone,
        fullName: form.fullName,
        role: form.role,
        permissions: form.role === "support" ? permDraft : undefined,
      });
      flash(
        form.role === "admin"
          ? "حساب مالک ساخته شد؛ ورود با شماره و کد تایید"
          : "حساب کارمند ساخته شد؛ ورود با شماره و کد تایید",
      );
      setForm({ phone: "", fullName: "", role: "support" });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------- ذخیره دسترسی‌ها ----------
  const savePerms = async (id: number, perms: Record<string, boolean>) => {
    setEditError("");
    setBusy(true);
    try {
      await api.post(`/api/admin/staff/${id}/permissions`, { permissions: perms });
      return true;
    } catch (e: any) {
      setEditError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // ---------- جزئیات ----------
  const openDetail = async (id: number) => {
    setError("");
    try {
      const d = await api.get<StaffRow>(`/api/admin/staff/${id}`);
      setDetail(d);
      setDetailId(id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  // ---------- ویرایش ----------
  const openEdit = (s: StaffRow) => {
    setError("");
    setEditError("");
    setPermDraft({ ...(s.permissions ?? {}) });
    setEditDraft({
      fullName: s.fullName,
      phone: s.phone,
      role: s.role,
      status: s.status === "suspended" ? "suspended" : "active",
    });
    setEditId(s.id);
  };

  const validateEdit = () => {
    if (!editDraft.fullName.trim()) {
      setEditError("نام و نام خانوادگی را وارد کنید");
      return false;
    }
    if (!/^09\d{9}$/.test(editDraft.phone.trim())) {
      setEditError("شماره موبایل را به‌صورت ۱۱ رقمی مثل 09121234567 وارد کنید");
      return false;
    }
    setEditError("");
    return true;
  };

  const saveEdit = async () => {
    if (!editId) return;
    if (!validateEdit()) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        fullName: editDraft.fullName,
        phone: editDraft.phone,
      };
      // تغییر نقش و وضعیت فقط برای مالک معنا دارد
      if (isOwner) {
        body.role = editDraft.role;
        body.status = editDraft.status;
      }
      await api.patch(`/api/admin/staff/${editId}`, body);
      flash("اطلاعات کارمند به‌روزرسانی شد");
      setEditId(null);
      load();
    } catch (e: any) {
      setEditError(e.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------- حذف ----------
  const doDelete = async () => {
    if (!confirmDelete) return;
    setError("");
    setBusy(true);
    try {
      const r = await api.del<{ softDeleted?: boolean; message?: string }>(
        `/api/admin/staff/${confirmDelete.id}`,
      );
      flash(r?.message || `حساب ${confirmDelete.fullName} حذف شد`);
      setConfirmDelete(null);
      if (detailId === confirmDelete.id) {
        setDetail(null);
        setDetailId(null);
      }
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!rows || catLoading) return <Spinner />;

  const editing = rows.find((r) => r.id === editId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">کارمندان</h1>
          <p className="mt-1 text-xs text-muted">
            دسترسی هر کارمند را جداگانه انتخاب کنید؛ هر بخشی که تیک نخورد
            برای او بسته می‌ماند.
          </p>
        </div>
        <Link href="/admin/users" className="btn-ghost text-sm">
          → کاربران
        </Link>
      </div>

      {catError && <Alert>{catError}</Alert>}
      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* ---------- ایجاد حساب جدید ---------- */}
      <div className="card space-y-3 p-5">
        <h2 className="text-sm font-bold">افزودن کارمند جدید</h2>

        <div className="grid gap-2 sm:grid-cols-2">
          {ROLE_OPTIONS.filter((o) => isOwner || o.value === "support").map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                setForm({ ...form, role: o.value as "support" | "admin" });
                if (o.value === "admin") setPermDraft({});
              }}
              className={`rounded-lg border p-3 text-right transition-colors ${
                form.role === o.value
                  ? "border-accent bg-accent/10"
                  : "border-line hover:bg-ink/[0.02]"
              }`}
            >
              <div className="text-xs font-bold">{o.label}</div>
              <div className="mt-0.5 text-[10px] leading-4 text-muted">{o.hint}</div>
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            <span className="label">نام و نام خانوادگی</span>
            <input
              className="input"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="label">شماره موبایل (ورود با کد تایید)</span>
            <input
              className="input"
              dir="ltr"
              inputMode="numeric"
              placeholder="0912…"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
        </div>

        {form.role === "support" && catalog && (
          <PermissionPicker
            catalog={catalog}
            value={permDraft}
            onChange={setPermDraft}
            lockedKeys={lockedForNew}
            disabled={busy}
          />
        )}

        {form.role === "admin" && (
          <p className="rounded-lg border border-brand/40 bg-accent/5 p-3 text-[11px] leading-5 text-muted">
            حساب مالک به همه بخش‌ها دسترسی کامل دارد و انتخاب دسترسی برایش
            لازم نیست. فقط به افراد مورد اعتماد بدهید.
          </p>
        )}

        <button
          className="btn-primary w-full"
          disabled={busy || !form.phone.trim() || !form.fullName.trim()}
          onClick={create}
        >
          <Icon name="plus" size={15} />
          ایجاد حساب
        </button>
      </div>

      {/* ---------- فهرست کارمندان ---------- */}
      <div className="space-y-2">
        {rows.map((s) => {
          const isMe = s.id === user?.id;
          return (
            <div key={s.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">{s.fullName}</span>
                    <span
                      className={`badge ${
                        s.role === "admin"
                          ? "bg-accent/15 text-accent"
                          : "bg-info/10 text-info"
                      }`}
                    >
                      {s.roleLabel}
                    </span>
                    <StatusBadge status={s.status} />
                    {s.isOnline && (
                      <span className="badge bg-success/10 text-success">آنلاین</span>
                    )}
                    {isMe && <span className="badge">شما</span>}
                  </div>
                  <div className="mt-1 text-xs text-muted" dir="ltr">
                    {s.phone}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    عضویت: {faDate(s.createdAt)} · {s.permissionCount} از{" "}
                    {catalog?.allKeys.length ?? 0} دسترسی
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  <button
                    className="btn-ghost text-xs"
                    onClick={() => openDetail(s.id)}
                  >
                    <Icon name="eye" size={14} /> جزئیات
                  </button>
                  <button
                    className="btn-ghost text-xs"
                    onClick={() => openEdit(s)}
                  >
                    <Icon name="pencil" size={14} /> ویرایش
                  </button>
                  {!isMe && (
                    <button
                      className="btn-ghost text-xs text-danger"
                      onClick={() => setConfirmDelete(s)}
                    >
                      <Icon name="trash" size={14} /> حذف
                    </button>
                  )}
                </div>
              </div>

              {/* خلاصه دسترسی‌ها به‌صورت چیپ */}
              {s.role === "support" && catalog && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {catalog.groups.map((g) => {
                    const on = g.items.filter(
                      (i) => s.effectivePermissions[i.key],
                    );
                    if (!on.length) return null;
                    return (
                      <span
                        key={g.key}
                        className="badge bg-success/10 text-[10px] text-success"
                      >
                        {g.label} ({on.length})
                      </span>
                    );
                  })}
                  {s.permissionCount === 0 && (
                    <span className="text-[11px] text-muted">
                      هنوز دسترسی‌ای به این کارمند داده نشده
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {rows.length === 0 && (
          <p className="card p-6 text-center text-sm text-muted">
            حسابی وجود ندارد
          </p>
        )}
      </div>

      {/* ---------- پنجره جزئیات ---------- */}
      {detail && (
        <Dialog
          open={!!detailId}
          onClose={() => {
            setDetail(null);
            setDetailId(null);
          }}
          title={`جزئیات ${detail.fullName}`}
        >
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-2 text-xs">
              {[
                ["نام", detail.fullName],
                ["شماره", detail.phone],
                ["نقش", detail.roleLabel],
                ["وضعیت", detail.status === "active" ? "فعال" : "تعلیق"],
                ["عضویت", faDate(detail.createdAt)],
                ["آخرین تغییر", faDate(detail.updatedAt)],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-lg border border-line p-2">
                  <dt className="text-[10px] text-muted">{k}</dt>
                  <dd className="mt-0.5 font-bold" dir={k === "شماره" ? "ltr" : undefined}>
                    {v as string}
                  </dd>
                </div>
              ))}
            </dl>

            {detail.stats && (
              <div>
                <h4 className="mb-1.5 text-xs font-bold">فعالیت</h4>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ["پیام پشتیبانی", detail.stats.messagesSent],
                    ["شکایت رسیدگی‌شده", detail.stats.complaintsResolved],
                    ["پرونده داوری‌شده", detail.stats.disputesDecided],
                  ].map(([label, n]) => (
                    <div
                      key={label as string}
                      className="rounded-lg border border-line p-2"
                    >
                      <div className="text-lg font-bold text-accent">{n as number}</div>
                      <div className="text-[10px] leading-4 text-muted">
                        {label as string}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {catalog && detail.role === "support" && (
              <div>
                <h4 className="mb-1.5 text-xs font-bold">دسترسی‌های فعال</h4>
                <div className="space-y-2">
                  {catalog.groups.map((g) => (
                    <div
                      key={g.key}
                      className="rounded-lg border border-line p-2"
                    >
                      <div className="text-[11px] font-bold">{g.label}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {g.items.map((i) => {
                          const on = !!detail.effectivePermissions[i.key];
                          return (
                            <span
                              key={i.key}
                              className={`badge text-[10px] ${
                                on
                                  ? "bg-success/10 text-success"
                                  : "bg-ink/5 text-muted"
                              }`}
                            >
                              {on ? "✓" : "✕"} {i.label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.role === "admin" && (
              <p className="rounded-lg border border-brand/40 bg-accent/5 p-3 text-[11px] leading-5 text-muted">
                حساب مالک به همه {catalog?.allKeys.length ?? 0} بخش دسترسی کامل دارد.
              </p>
            )}
          </div>
        </Dialog>
      )}

      {/* ---------- پنجره ویرایش ---------- */}
      {editing && (
        <Dialog
          open={!!editId}
          onClose={() => {
            setEditId(null);
            setEditError("");
          }}
          title={`ویرایش ${editing.fullName}`}
        >
          <div className="space-y-3">
            {editError && <Alert>{editError}</Alert>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span className="label">نام و نام خانوادگی</span>
                <input
                  className="input"
                  value={editDraft.fullName}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, fullName: e.target.value })
                  }
                />
              </label>
              <label className="field">
                <span className="label">شماره موبایل</span>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  value={editDraft.phone}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, phone: e.target.value })
                  }
                />
              </label>
            </div>

            {isOwner && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  <span className="label">نقش</span>
                  <select
                    className="input"
                    value={editDraft.role}
                    disabled={editing.id === user?.id}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, role: e.target.value })
                    }
                  >
                    <option value="support">کارمند</option>
                    <option value="admin">مالک (مدیر کل)</option>
                  </select>
                </label>
                <label className="field">
                  <span className="label">وضعیت</span>
                  <select
                    className="input"
                    value={editDraft.status}
                    disabled={editing.id === user?.id}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, status: e.target.value })
                    }
                  >
                    <option value="active">فعال</option>
                    <option value="suspended">تعلیق</option>
                  </select>
                </label>
              </div>
            )}

            {editing.id === user?.id && isOwner && (
              <p className="text-[11px] text-muted">
                نقش و وضعیت حساب خودتان قابل تغییر نیست تا همیشه یک مالک فعال
                باقی بماند.
              </p>
            )}

            {/* دسترسی‌ها فقط برای کارمند معنا دارد */}
            {editing.role === "support" && catalog && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold">دسترسی‌های این کارمند</h4>
                <PermissionPicker
                  catalog={catalog}
                  value={permDraft}
                  onChange={setPermDraft}
                  lockedKeys={lockedForEdit}
                  disabled={busy || editing.id === user?.id}
                />
              </div>
            )}

            {editing.role === "admin" && (
              <p className="rounded-lg border border-brand/40 bg-accent/5 p-3 text-[11px] leading-5 text-muted">
                با تغییر نقش به «مالک»، دسترسی‌های انتخاب‌شده بی‌اثر می‌شود و
                دسترسی کامل اعمال می‌گردد.
              </p>
            )}

            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                disabled={busy}
                onClick={async () => {
                  if (!validateEdit()) return;
                  if (editing.role === "support" && editing.id !== user?.id) {
                    const saved = await savePerms(editing.id, permDraft);
                    if (!saved) return;
                  }
                  await saveEdit();
                }}
              >
                ذخیره تغییرات
              </button>
              <button
                className="btn-ghost"
                onClick={() => {
                  setEditId(null);
                  setEditError("");
                }}
              >
                انصراف
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {/* ---------- تأیید حذف ---------- */}
      {confirmDelete && (
        <Dialog
          open={!!confirmDelete}
          onClose={() => setConfirmDelete(null)}
          title="حذف کارمند"
        >
          <div className="space-y-3">
            <p className="text-sm leading-6">
              آیا از حذف حساب{" "}
              <b>{confirmDelete.fullName}</b> مطمئن هستید؟ این کار برگشت‌پذیر نیست.
            </p>
            {confirmDelete.role === "admin" && (
              <p className="rounded-lg border border-brand/40 bg-accent/5 p-2 text-[11px] leading-5">
                حساب مالک به‌جای حذف، تعلیق می‌شود تا سابقه مالی و تصمیم‌های داوری
                او حفظ شود.
              </p>
            )}
            <div className="flex gap-2">
              <button
                className="btn-primary flex-1 bg-danger text-white"
                disabled={busy}
                onClick={doDelete}
              >
                بله، حذف کن
              </button>
              <button className="btn-ghost" onClick={() => setConfirmDelete(null)}>
                انصراف
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
