"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Empty, Spinner, StatusBadge } from "@/components/ui";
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
  ownershipDocUrl: string | null;
  licenseDocUrl: string | null;
  createdAt: string | null;
}

export default function AdminInstitutesPage() {
  const [rows, setRows] = useState<InstituteRow[] | null>(null);
  const [busy, setBusy] = useState(0);

  const load = () => {
    api.get<InstituteRow[]>("/api/admin/institutes").then(setRows).catch(() => setRows([]));
  };
  useEffect(load, []);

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
      <h1 className="flex items-center gap-2 text-xl font-black">
        <Icon name="badge" size={22} className="text-brand" />
        مدیریت موسسات
      </h1>

        {rows === null ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <Empty text="موسسه‌ای ثبت نشده" />
        ) : (
          <div className="space-y-3">
            {rows.map((i) => (
              <div key={i.id} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-black">{i.name}</span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status={i.status} />
                    <span className="text-xs text-muted">#{i.id}</span>
                  </span>
                </div>

                <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                  <div className="flex justify-between border-b border-line/50 py-1">
                    <span className="text-muted">مدیر</span>
                    <span className="font-bold">
                      {i.managerName} <span dir="ltr" className="text-muted">{i.managerPhone}</span>
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-line/50 py-1">
                    <span className="text-muted">اعضا</span>
                    <span>{i.memberCount.toLocaleString("fa-IR")}{i.capacity ? ` از ${i.capacity.toLocaleString("fa-IR")} ظرفیت` : ""}</span>
                  </div>
                  {i.foundedAt && (
                    <div className="flex justify-between border-b border-line/50 py-1">
                      <span className="text-muted">تاریخ تاسیس</span>
                      <span>{i.foundedAt}</span>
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
                  <p className="rounded-xl bg-panel2 p-3 text-xs leading-6 text-muted">{i.description}</p>
                )}

                <div className="flex flex-wrap gap-2 text-xs">
                  {i.ownershipDocUrl && (
                    <a className="btn-ghost !py-1.5" href={fileUrl(i.ownershipDocUrl) ?? "#"} target="_blank" rel="noreferrer">
                      <Icon name="clip" size={14} />
                      سند مالکیت/اجاره‌نامه
                    </a>
                  )}
                  {i.licenseDocUrl && (
                    <a className="btn-ghost !py-1.5" href={fileUrl(i.licenseDocUrl) ?? "#"} target="_blank" rel="noreferrer">
                      <Icon name="badge" size={14} />
                      جواز کسب
                    </a>
                  )}
                </div>

                {i.status === "pending" && (
                  <div className="flex gap-2">
                    <button className="btn-primary flex-1 !py-2 text-sm" disabled={busy === i.id} onClick={() => setStatus(i.id, "active")}>
                      <Icon name="check" size={16} />
                      تایید موسسه
                    </button>
                    <button className="btn-danger flex-1 !py-2 text-sm" disabled={busy === i.id} onClick={() => setStatus(i.id, "rejected")}>
                      <Icon name="x" size={16} />
                      رد
                    </button>
                  </div>
                )}
                {i.status === "active" && (
                  <button className="btn-danger w-full !py-2 text-sm" disabled={busy === i.id} onClick={() => setStatus(i.id, "suspended")}>
                    تعلیق موسسه
                  </button>
                )}
                {i.status === "suspended" && (
                  <button className="btn-primary w-full !py-2 text-sm" disabled={busy === i.id} onClick={() => setStatus(i.id, "active")}>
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
