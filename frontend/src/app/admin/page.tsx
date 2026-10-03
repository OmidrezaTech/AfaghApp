"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Spinner } from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";
import { money } from "@/lib/types";

interface Dash {
  users: { total: number; customers: number; operators: number; institutes: number };
  orders: { active: number; completed: number };
  money: { escrow: number; commission: number; pendingSettlements: number };
  alerts: { openTickets: number; openComplaints: number; pendingReceipts: number; pendingCharges?: number };
}

export default function AdminDashboard() {
  const [d, setD] = useState<Dash | null>(null);

  const load = useCallback(() => {
    api.get<Dash>("/api/admin/dashboard").then(setD).catch(() => setD(null));
  }, []);

  useEffect(() => {
    load();
    // real-time: هر رخداد staff → داشبورد بدون لود تازه شود
    const onRefresh = () => load();
    window.addEventListener("afagh:staff:refresh", onRefresh);
    window.addEventListener("afagh:order:status", onRefresh);
    return () => {
      window.removeEventListener("afagh:staff:refresh", onRefresh);
      window.removeEventListener("afagh:order:status", onRefresh);
    };
  }, [load]);

  if (!d) return <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-black">داشبورد ادمین</h1>

      {/* هشدارها */}
      <div className="grid gap-2 sm:grid-cols-3">
        {d.alerts.pendingCharges != null && d.alerts.pendingCharges > 0 && (
          <Link href="/admin/payments" className="card border-warn/40 p-4 text-sm text-warn">
            {d.alerts.pendingCharges} درخواست شارژ کیف پول
          </Link>
        )}
        {d.alerts.pendingReceipts > 0 && (
          <Link href="/admin/payments" className="card border-warn/40 p-4 text-sm text-warn">
            {d.alerts.pendingReceipts} رسید واریز منتظر تایید
          </Link>
        )}
        {d.alerts.openComplaints > 0 && (
          <Link href="/support/complaints" className="card border-danger/40 p-4 text-sm text-danger">
            {d.alerts.openComplaints} شکایت باز
          </Link>
        )}
        {d.alerts.openTickets > 0 && (
          <Link href="/support" className="card border-brand/40 p-4 text-sm text-accent">
            {d.alerts.openTickets} تیکت بی‌پاسخ
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="کل کاربران" value={String(d.users.total)} icon="users" />
        <Stat label="مشتریان" value={String(d.users.customers)} icon="user" />
        <Stat label="اپراتورها" value={String(d.users.operators)} icon="gear" />
        <Stat label="موسسات" value={String(d.users.institutes)} icon="badge" />
        <Stat label="سفارش‌های فعال" value={String(d.orders.active)} icon="box" />
        <Stat label="تکمیل‌شده" value={String(d.orders.completed)} icon="check" />
        <Stat label="در صندوق امانی" value={money(d.money.escrow)} icon="card" />
        <Stat label="درآمد کمیسیون" value={money(d.money.commission)} icon="tag" />
      </div>

      <div className="card p-4 text-sm text-muted">
        در انتظار تسویه: <b className="text-warn">{money(d.money.pendingSettlements)}</b>
      </div>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: IconName }) {
  return (
    <div className="card p-4 text-center">
      <div className="flex justify-center text-accent">
        <Icon name={icon} size={22} />
      </div>
      <div className="mt-1 text-sm font-black">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  );
}
