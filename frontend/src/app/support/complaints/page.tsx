"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate, money } from "@/lib/types";

interface Complaint {
  id: number;
  orderId: number;
  filedBy: number;
  againstUserId: number | null;
  reason: string;
  status: string;
  orderStatus: string | null;
  orderAmount: number;
  defenseText: string | null;
  defenseByName: string | null;
  defenseAt: string | null;
  createdAt: string | null;
}

export default function ComplaintsPage() {
  const [rows, setRows] = useState<Complaint[] | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    api
      .get<Complaint[]>("/api/support/complaints")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(() => {
    load();
  }, []);

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title ">شکایات و داوری</h1>
      </div>

      {error && <Alert>{error}</Alert>}

      {rows.length === 0 ? (
        <Empty text="شکایتی وجود ندارد" />
      ) : (
        <div className="space-y-3">
          {rows.map((c) => {
            const isOpen = c.status !== "resolved";
            return (
              <div key={c.id} className="card space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    شکایت #{c.id} — سفارش #{c.orderId}
                  </span>
                  <span
                    className={`badge ${isOpen ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}
                  >
                    {isOpen ? "باز" : "حل‌شده"}
                  </span>
                </div>
                <p className="text-sm leading-6">{c.reason}</p>
                <div className="text-xs text-muted">
                  ثبت‌کننده: کاربر #{c.filedBy} · مبلغ سفارش:{" "}
                  {money(c.orderAmount)} · {faDate(c.createdAt)}
                </div>

                {/* دفاعیه طرف مقابل — برای داوری لازم است */}
                {c.defenseText && (
                  <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] font-bold text-accent">
                      دفاعیه {c.defenseByName} · {faDate(c.defenseAt)}
                      <span className="badge bg-line/60 text-muted">
                        نهایی · یک‌بار ثبت شده
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-7">
                      {c.defenseText}
                    </p>
                  </div>
                )}

                {isOpen && (
                  <div className="space-y-2 border-t border-line pt-3">
                    <Alert tone="info">
                      صدور رأی بر اساس اقلام فاکتور انجام می‌شود: برای هر قلم
                      تعیین می‌کنید کدام بخش درست انجام شده و کدام مورد شکایت
                      است، سپس سهم هر طرف تعیین و مبلغ تسویه می‌شود.
                    </Alert>
                    <Link
                      href="/admin/arbitration"
                      className="btn-primary w-full"
                    >
                      <Icon name="gavel" size={16} />
                      رفتن به پنل داوری و بررسی پرونده
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
