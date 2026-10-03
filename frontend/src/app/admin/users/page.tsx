"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, Stars, StatusBadge } from "@/components/ui";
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

  const load = (q = search) => {
    const p = new URLSearchParams();
    if (role) p.set("role", role);
    if (status) p.set("status", status);
    if (q.trim()) p.set("search", q.trim());
    setRows(null);
    api
      .get<Row[]>(`/api/admin/users?${p.toString()}`)
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };

  useEffect(() => {
    const t = setTimeout(() => load(search), 350); // debounce سرچ زنده
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, status]);

  // real-time: آنلاین/آفلاین شدن کاربران → بروزرسانی محلی نقطه وضعیت (بدون refetch)
  useEffect(() => {
    const onPresence = (e: Event) => {
      const d = (e as CustomEvent<{ userId: number; isOnline: boolean }>).detail;
      if (!d) return;
      setRows((prev) =>
        prev?.map((r) => (r.id === d.userId ? { ...r, isOnline: d.isOnline } : r)) ?? prev
      );
    };
    window.addEventListener("afagh:presence", onPresence);
    return () => window.removeEventListener("afagh:presence", onPresence);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black">مدیریت کاربران</h1>
        <Link href="/admin/staff" className="btn-ghost text-sm">
          👔 حساب‌های کارمندی
        </Link>
      </div>

      {/* جست‌وجو */}
      <div className="card flex flex-col gap-2 p-4 sm:flex-row">
        <div className="relative flex-1">
          <input
            className="input pr-9"
            placeholder="جست‌وجو بر اساس نام یا شماره موبایل..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              const t = setTimeout(() => load(e.target.value), 350);
              return () => clearTimeout(t);
            }}
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
            <Icon name="user" size={16} />
          </span>
        </div>
        <select className="input sm:w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">همه وضعیت‌ها</option>
          <option value="active">فعال</option>
          <option value="pending">در انتظار</option>
          <option value="suspended">معلوق</option>
          <option value="rejected">رد شده</option>
        </select>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {[
          ["", "همه"],
          ["customer", "مشتریان"],
          ["operator", "اپراتورها"],
          ["institute_manager", "موسسات"],
          ["support", "پشتیبان‌ها"],
          ["admin", "مالکان"],
        ].map(([v, l]) => (
          <button
            key={v}
            onClick={() => setRole(v)}
            className={`badge border ${role === v ? "border-brand bg-accent/10 text-accent" : "border-line text-muted"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {error && <Alert>{error}</Alert>}

      {!rows ? (
        <Spinner />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="p-3 text-right">کاربر</th>
                <th className="p-3 text-right">نقش</th>
                <th className="p-3 text-right">تاریخ و زمان عضویت</th>
                <th className="p-3 text-right">امتیاز</th>
                <th className="p-3 text-right">وضعیت</th>
                <th className="p-3 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className="border-b border-line/50 last:border-0 hover:bg-white/5">
                  <td className="p-3">
                    <div className="font-bold">
                      {u.fullName || "—"} {u.isOnline && <span className="text-xs text-success">● آنلاین</span>}
                    </div>
                    <div className="text-xs text-muted" dir="ltr">{u.phone}</div>
                  </td>
                  <td className="p-3 text-muted">{ROLE_FA[u.role] ?? u.role}</td>
                  <td className="p-3 text-xs text-muted" title={u.createdAt ?? ""}>
                    {faDate(u.createdAt)}
                  </td>
                  <td className="p-3">
                    <Stars value={u.avgRating} size="text-xs" />
                  </td>
                  <td className="p-3">
                    <StatusBadge status={u.status} />
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/admin/users/${u.id}`} className="badge bg-accent/10 text-accent">
                        جزئیات
                      </Link>
                      {u.role === "customer" && (
                        <Link
                          href={`/admin/users/${u.id}/vault`}
                          className="badge bg-ink/[0.06] text-muted hover:text-accent"
                          title="مشاهده بانک مدارک مشتری"
                        >
                          <Icon name="archive" size={12} />
                          بانک مدارک
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted">
                    کاربری یافت نشد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
