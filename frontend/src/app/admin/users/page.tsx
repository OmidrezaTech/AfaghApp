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
  support: "پشتیبان",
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
  const requestId = useRef(0);

  const load = (q = search) => {
    const p = new URLSearchParams();
    if (role) p.set("role", role);
    if (status) p.set("status", status);
    if (q.trim()) p.set("search", q.trim());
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

  useEffect(() => {
    const t = setTimeout(() => load(search), 350); // debounce سرچ زنده
    return () => clearTimeout(t);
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
          <Link href="/admin/staff" className="btn-ghost btn-sm">
            <Icon name="briefcase" size={15} />
            حساب‌های کارمندی
          </Link>
        }
      />
      <FilterTabs
        value={role}
        onChange={setRole}
        label="فیلتر نقش کاربران"
        items={[
          { value: "", label: "همه کاربران" },
          { value: "customer", label: "مشتریان" },
          { value: "operator", label: "اپراتورها" },
          { value: "institute_manager", label: "مؤسسات" },
          { value: "support", label: "پشتیبان‌ها" },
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
                            className="block text-[11px] text-muted"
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
