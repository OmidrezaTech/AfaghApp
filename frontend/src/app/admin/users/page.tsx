"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  Alert,
  Spinner,
  Stars,
  StatusBadge,
  PageHeader,
  FilterTabs,
  Pagination,
} from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate } from "@/lib/types";
import { normalizeDigits } from "@/lib/useOtpResendCooldown";

interface Row {
  id: number;
  phone: string;
  fullName: string;
  role: string;
  status: string;
  isOnline: boolean;
  avgRating: number;
  createdAt: string | null;
}

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر موسسه",
  support: "کارمند",
  admin: "ادمین/مالک",
};

export default function AdminUsers() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<"newest" | "name" | "rating">("newest");
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    phone: "",
    fullName: "",
    role: "operator",
    nationalId: "",
    sheba: "",
  });
  const [createError, setCreateError] = useState("");
  const [createOk, setCreateOk] = useState("");
  const [creating, setCreating] = useState(false);
  const requestId = useRef(0);
  const createLock = useRef(false);

  const load = (q = search) => {
    const p = new URLSearchParams();
    if (role) p.set("role", role);
    if (status) p.set("status", status);
    if (q.trim()) p.set("search", normalizeDigits(q.trim()));
    const id = ++requestId.current;
    setError("");
    setRows(null);
    api
      .get<Row[]>(`/api/admin/users?${p.toString()}`)
      .then((data) => {
        if (id === requestId.current) setRows(data);
      })
      .catch((e) => {
        if (id !== requestId.current) return;
        setError(e.message);
        setRows([]);
      });
  };

  const createUser = async () => {
    if (createLock.current) return;
    setCreateError("");
    setCreateOk("");
    if (!createForm.phone.trim() || !createForm.fullName.trim()) {
      setCreateError("شماره موبایل و نام الزامی است.");
      return;
    }
    createLock.current = true;
    setCreating(true);
    api
      .post("/api/admin/users", {
        phone: normalizeDigits(createForm.phone.trim()),
        fullName: createForm.fullName.trim(),
        role: createForm.role,
        nationalId: normalizeDigits(createForm.nationalId.trim()) || null,
        sheba: normalizeDigits(createForm.sheba.trim()) || null,
      })
      .then(() => {
        setCreateOk("حساب کاربر با موفقیت ساخته شد.");
        setCreateForm({ phone: "", fullName: "", role: "operator", nationalId: "", sheba: "" });
        setShowCreate(false);
        load();
      })
      .catch((e) => {
        setCreateError(e.message);
      })
      .finally(() => {
        createLock.current = false;
        setCreating(false);
      });
  };

  useEffect(() => {
    requestId.current++;
    const t = setTimeout(() => load(search), 350); // debounce سرچ زنده
    return () => { clearTimeout(t); requestId.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, status, search]);

  useEffect(() => {
    setPage(1);
  }, [role, status, search, sort]);

  // real-time: آنلاین/آفلاین شدن کاربران → بروزرسانی محلی نقطه وضعیت (بدون refetch)
  useEffect(() => {
    const onPresence = (e: Event) => {
      const d = (e as CustomEvent<{ userId: number; isOnline: boolean }>)
        .detail;
      if (!d) return;
      setRows(
        (prev) =>
          prev?.map((r) =>
            r.id === d.userId ? { ...r, isOnline: d.isOnline } : r,
          ) ?? prev,
      );
    };
    window.addEventListener("afagh:presence", onPresence);
    return () => window.removeEventListener("afagh:presence", onPresence);
  }, []);

  const sorted = useMemo(
    () =>
      [...(rows ?? [])].sort((a, b) =>
        sort === "name"
          ? (a.fullName || "").localeCompare(b.fullName || "", "fa")
          : sort === "rating"
            ? b.avgRating - a.avgRating
            : (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      ),
    [rows, sort],
  );
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(sorted.length / 20)),
  );
  const shown = sorted.slice((currentPage - 1) * 20, currentPage * 20);
  return (
    <div className="space-y-5">
      <PageHeader
        title="کاربران"
        description="حساب‌ها، نقش‌ها و وضعیت دسترسی کاربران آفاق را مدیریت کنید."
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => { setCreateError(""); setCreateOk(""); setShowCreate(true); }}
            >
              <Icon name="add" size={15} />
              افزودن اپراتور/کاربر
            </button>
            <Link href="/admin/staff" className="btn-ghost btn-sm">
              <Icon name="briefcase" size={15} />
              حساب‌های کارمندی
            </Link>
          </div>
        }
      />
      {createOk && <div role="status" className="card border-brand/30 p-3 text-sm text-success">{createOk}</div>}
      {showCreate && (
        <div className="card space-y-4 border-2 border-primary/30 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">ایجاد دستی حساب کاربر یا اپراتور</h3>
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={creating}
              onClick={() => setShowCreate(false)}
            >
              انصراف
            </button>
          </div>
          {createError && <Alert>{createError}</Alert>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="create-phone" className="text-sm font-medium">شماره موبایل</label>
              <input
                className="input mt-1 w-full"
                placeholder="09123456789"
                id="create-phone"
                disabled={creating}
                dir="ltr" inputMode="tel" autoComplete="tel"
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm({ ...createForm, phone: e.target.value })
                }
              />
            </div>
            <div>
              <label htmlFor="create-fullName" className="text-sm font-medium">نام و نام خانوادگی</label>
              <input
                className="input mt-1 w-full"
                placeholder="نام متخصص یا کاربر"
                id="create-fullName"
                disabled={creating}
                value={createForm.fullName}
                onChange={(e) =>
                  setCreateForm({ ...createForm, fullName: e.target.value })
                }
              />
            </div>
            <div>
              <label htmlFor="create-role" className="text-sm font-medium">نقش کاربر</label>
              <select
                className="input mt-1 w-full"
                id="create-role"
                disabled={creating}
                value={createForm.role}
                onChange={(e) =>
                  setCreateForm({ ...createForm, role: e.target.value })
                }
              >
                <option value="operator">اپراتور (متخصص)</option>
                <option value="institute_manager">مدیر مؤسسه</option>
                <option value="customer">مشتری</option>
              </select>
            </div>
            <div>
              <label htmlFor="create-nationalId" className="text-sm font-medium">کد ملی (اختیاری)</label>
              <input
                className="input mt-1 w-full"
                placeholder="۱۰ رقم"
                id="create-nationalId"
                disabled={creating}
                dir="ltr" inputMode="numeric"
                value={createForm.nationalId}
                onChange={(e) =>
                  setCreateForm({ ...createForm, nationalId: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="create-sheba" className="text-sm font-medium">شماره شبا (اختیاری)</label>
              <input
                className="input mt-1 w-full"
                placeholder="IR..."
                id="create-sheba"
                disabled={creating}
                dir="ltr"
                value={createForm.sheba}
                onChange={(e) =>
                  setCreateForm({ ...createForm, sheba: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={creating}
              onClick={() => setShowCreate(false)}
            >
              بستن
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={creating}
              onClick={createUser}
            >
              {creating ? "در حال ایجاد..." : "ثبت و ایجاد حساب"}
            </button>
          </div>
        </div>
      )}
      <FilterTabs
        value={role}
        onChange={setRole}
        label="فیلتر نقش کاربران"
        items={[
          { value: "", label: "همه کاربران" },
          { value: "customer", label: "مشتریان" },
          { value: "operator", label: "اپراتورها" },
          { value: "institute_manager", label: "مؤسسات" },
          { value: "support", label: "کارمندان" },
          { value: "admin", label: "مالکان" },
        ]}
      />
      <div className="filter-bar">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            className="input !pr-9"
            aria-label="جستجوی کاربران"
            placeholder="جستجوی نام یا شماره موبایل..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && load()}
          />
        </div>
        <select
          className="input !w-auto flex-1 sm:flex-none"
          aria-label="وضعیت حساب"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="active">فعال</option>
          <option value="pending">در انتظار</option>
          <option value="suspended">تعلیق‌شده</option>
          <option value="rejected">رد شده</option>
        </select>
        <select
          className="input !w-auto flex-1 sm:flex-none"
          aria-label="مرتب‌سازی کاربران"
          value={sort}
          onChange={(event) => setSort(event.target.value as typeof sort)}
        >
          <option value="newest">جدیدترین عضویت</option>
          <option value="name">نام کاربر</option>
          <option value="rating">بیشترین امتیاز</option>
        </select>
        <button
          type="button"
          className="btn-ghost btn-icon"
          aria-label="تازه‌سازی کاربران"
          onClick={() => load()}
        >
          <Icon name="refresh" size={16} />
        </button>
      </div>
      {error && (
        <Alert>
          {error}{" "}
          <button
            type="button"
            className="mr-2 underline"
            onClick={() => load()}
          >
            تلاش دوباره
          </button>
        </Alert>
      )}
      {!rows ? (
        <Spinner />
      ) : (
        <div className="table-surface">
          <div
            className="table-scroll"
            role="region"
            aria-label="جدول کاربران"
            tabIndex={0}
          >
            <table className="data-table min-w-[740px]">
              <caption className="sr-only">فهرست کاربران و وضعیت حساب</caption>
              <thead>
                <tr>
                  <th scope="col">کاربر</th>
                  <th scope="col">نقش</th>
                  <th scope="col">عضویت</th>
                  <th scope="col">امتیاز</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">
                    <span className="sr-only">عملیات</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel2 text-xs font-medium text-muted">
                          {(user.fullName || "؟").charAt(0)}
                        </span>
                        <div>
                          <div className="flex items-center gap-2 font-medium">
                            {user.fullName || "—"}
                            {user.isOnline && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-success"
                                title="آنلاین"
                              />
                            )}
                          </div>
                          <bdi
                            className="block text-[13px] text-muted"
                            dir="ltr"
                          >
                            {user.phone}
                          </bdi>
                        </div>
                      </div>
                    </td>
                    <td className="text-xs text-muted">
                      {ROLE_FA[user.role] ?? user.role}
                    </td>
                    <td
                      className="text-xs text-muted"
                      title={user.createdAt ?? ""}
                    >
                      {faDate(user.createdAt)}
                    </td>
                    <td>
                      <Stars value={user.avgRating} size="text-xs" />
                    </td>
                    <td>
                      <StatusBadge status={user.status} />
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="btn-quiet btn-sm"
                        >
                          جزئیات
                          <Icon name="forward" size={12} />
                        </Link>
                        {user.role === "customer" && (
                          <Link
                            href={`/admin/users/${user.id}/vault`}
                            className="btn-quiet btn-icon"
                            aria-label={`بانک مدارک ${user.fullName}`}
                            title="بانک مدارک"
                          >
                            <Icon name="archive" size={15} />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={6}>
                      <div className="flex flex-col items-center gap-2 py-12 text-center">
                        <Icon name="search" size={24} className="text-muted" />
                        <p className="text-sm font-medium">کاربری یافت نشد</p>
                        <p className="text-xs text-muted">
                          عبارت جستجو یا فیلترها را تغییر دهید.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={currentPage}
            total={sorted.length}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
