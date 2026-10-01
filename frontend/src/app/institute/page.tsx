"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Empty, Spinner, Stars } from "@/components/ui";
import Icon from "@/components/Icon";
import { isOnline, usePresence } from "@/lib/presence";
import { money } from "@/lib/types";

interface Member {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
}

/** نقطه آنلاین/آفلاین زنده */
function OnlineDot({ id, fallback }: { id: number; fallback?: boolean }) {
  const online = usePresence((s) => s.online);
  const isOn = isOnline(online, id) || !!fallback;
  return (
    <span
      title={isOn ? "آنلاین" : "آفلاین"}
      className={`inline-flex items-center gap-1.5 text-xs ${isOn ? "text-success" : "text-muted"}`}
    >
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full ring-2 ring-panel ${
          isOn ? "bg-success" : "bg-muted/40"
        }`}
      />
      {isOn ? "آنلاین" : "آفلاین"}
    </span>
  );
}

export default function InstituteHome() {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [orders, setOrders] = useState<any[] | null>(null);

  const loadTeam = useCallback(() => {
    api.get<Member[]>("/api/users/team").then(setTeam).catch(() => setTeam([]));
  }, []);
  const loadOrders = useCallback(() => {
    api.get<any[]>("/api/orders/institute").then(setOrders).catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    loadTeam();
    loadOrders();
    // بلادرنگ: سفارش‌های جدید + تغییر وضعیت + حضور اعضا
    const handlers: Record<string, () => void> = {
      "afagh:order:new": loadOrders,
      "afagh:order:status": loadOrders,
      "afagh:order:accepted": loadOrders,
      "afagh:order:released": loadOrders,
      "afagh:order:cancelled": loadOrders,
    };
    for (const [ev, fn] of Object.entries(handlers)) window.addEventListener(ev, fn);
    // حضور: بروزرسانی فقط دات‌ها (فقط fallbackهای isOnline را تازه می‌کند)
    const onPresence = () => loadTeam();
    window.addEventListener("afagh:presence", onPresence);
    const poll = setInterval(loadTeam, 60000); // نگهداری فهرست اعضا
    return () => {
      for (const [ev, fn] of Object.entries(handlers)) window.removeEventListener(ev, fn);
      window.removeEventListener("afagh:presence", onPresence);
      clearInterval(poll);
    };
  }, [loadTeam, loadOrders]);

  if (!team || !orders) return <Spinner />;

  const completed = orders.filter((o) => o.status === "completed");
  const totalIncome = completed.reduce((s, o) => s + (o.operatorAmount ?? 0), 0);
  const avgRating =
    team.length > 0
      ? team.reduce((s, m) => s + (m.avgRating || 0), 0) / team.filter((m) => m.avgRating > 0).length || 0
      : 0;

  const sorted = [...team].sort((a, b) => b.avgRating - a.avgRating);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-black">پنل موسسه</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4 text-center">
          <div className="text-lg font-black text-success">{money(totalIncome)}</div>
          <div className="text-[11px] text-muted">درآمد کل موسسه</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-lg font-black">{team.length}</div>
          <div className="text-[11px] text-muted">اعضای تیم</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-lg font-black">{completed.length}</div>
          <div className="text-[11px] text-muted">کارهای تکمیل‌شده</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-lg font-black">{avgRating ? avgRating.toFixed(1) : "—"}</div>
          <div className="text-[11px] text-muted">میانگین امتیاز تیم</div>
        </div>
      </div>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="users" size={16} />
          جدول مقایسه اپراتورها
        </h2>
        {team.length === 0 ? (
          <Empty text="هنوز عضوی ندارید. از تب «تیم من» دعوت کنید." />
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="p-3 text-right">نام</th>
                  <th className="p-3 text-right">نقش</th>
                  <th className="p-3 text-right">امتیاز</th>
                  <th className="p-3 text-right">وضعیت</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((m) => (
                  <tr key={m.id} className="border-b border-line/50 last:border-0">
                    <td className="p-3 font-bold">{m.fullName}</td>
                    <td className="p-3 text-muted">{m.role === "institute_manager" ? "مدیر" : "کارمند"}</td>
                    <td className="p-3">
                      <Stars value={m.avgRating} size="text-xs" />
                    </td>
                    <td className="p-3">
                      <OnlineDot id={m.id} fallback={m.isOnline} />
                    </td>
                    <td className="p-3">
                      <Link href={`/institute/team?member=${m.id}`} className="text-xs text-brand">
                        جزئیات
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="box" size={16} />
          آخرین سفارش‌های موسسه
        </h2>
        {orders.length === 0 ? (
          <Empty text="سفارشی ثبت نشده" />
        ) : (
          <div className="card divide-y divide-line">
            {orders.slice(0, 10).map((o) => (
              <Link key={o.id} href={`/app/orders/${o.id}`} className="flex items-center justify-between p-4 text-sm hover:bg-white/5">
                <span className="font-bold">{o.title || o.categoryName}</span>
                <span className="text-xs text-muted">{money(o.operatorAmount)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
