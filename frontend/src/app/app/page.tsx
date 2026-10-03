"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { Empty, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";
import { isOnline, usePresence } from "@/lib/presence";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  ORDER_STATUS_FA,
  faDate,
  money,
  type Order,
} from "@/lib/types";

/** نقطه سبز آنلاین / خاکستری آفلاین */
function OnlineDot({ id, fallback }: { id?: number | null; fallback?: boolean }) {
  const online = usePresence((s) => s.online);
  const isOn = isOnline(online, id) || !!fallback;
  return (
    <span
      title={isOn ? "آنلاین" : "آفلاین"}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-panel ${
        isOn ? "bg-success" : "bg-muted/40"
      }`}
    />
  );
}

/** پیام‌رسان مشتری: گفتگوهای فعال + آرشیو + دکمه شناور «کار جدید» */
export default function CustomerHome() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [showArchive, setShowArchive] = useState(false);

  const load = useCallback(() => {
    api.get<Order[]>("/api/orders/mine").then(setOrders).catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    load();
    const onRefresh = () => load();
    for (const ev of [
      "afagh:order:status",
      "afagh:order:accepted",
      "afagh:order:new",
      "afagh:order:released",
      "afagh:order:cancelled",
      "afagh:message:new",
    ]) {
      window.addEventListener(ev, onRefresh);
    }
    return () => {
      for (const ev of [
        "afagh:order:status",
        "afagh:order:accepted",
        "afagh:order:new",
        "afagh:order:released",
        "afagh:order:cancelled",
        "afagh:message:new",
      ]) {
        window.removeEventListener(ev, onRefresh);
      }
    };
  }, [load]);

  if (orders === null) return <Spinner />;

  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const archive = orders
    .filter((o) => ARCHIVED_STATUSES.includes(o.status))
    .sort((a, b) => (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? ""));

  return (
    <div className="space-y-5 pb-24">
      {/* هدر */}
      <div className="card flex items-center gap-3 p-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon name="user" size={22} />
        </div>
        <div className="flex-1">
          <h1 className="text-base font-black">{user?.fullName}</h1>
          <p className="mt-0.5 text-xs text-muted">
            {active.length > 0
              ? `${active.length} گفتگوی فعال`
              : "روی «کار جدید» بزنید تا شروع کنید"}
          </p>
        </div>
        <Link
          href="/app/wallet"
          className="flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-bold text-success"
        >
          <Icon name="wallet" size={15} />
          کیف پول
        </Link>
      </div>

      {/* گفتگوهای فعال */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="chat" size={16} />
          گفتگوهای فعال ({active.length})
        </h2>
        {active.length === 0 ? (
          <Empty text="هنوز کاری شروع نکرده‌اید — دکمه «کار جدید» را بزنید" />
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {active.map((o) => (
              <Link
                key={o.id}
                href={`/app/orders/${o.id}`}
                className="flex items-center gap-3 p-4 transition-colors hover:bg-white/5"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Icon name="box" size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
                      {/* فقط نام اپراتور + نقطه آنلاین — بدون اطلاعات دیگر */}
                      <span className="truncate">
                        {o.operatorName ?? "در انتظار اپراتور…"}
                      </span>
                      {o.operatorId && <OnlineDot id={o.operatorId} fallback={o.operatorOnline} />}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted">
                      {faDate(o.updatedAt ?? o.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted">{ORDER_STATUS_FA[o.status] ?? o.status}</span>
                    {o.amount > 0 && (
                      <span className="shrink-0 text-xs font-bold text-warn">{money(o.amount)}</span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* آرشیو */}
      <section>
        <button
          onClick={() => setShowArchive((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-sm font-bold text-muted"
        >
          <span className="flex items-center gap-2">
            <Icon name="archive" size={16} />
            آرشیو ({archive.length})
          </span>
          <span className={`transition-transform ${showArchive ? "rotate-180" : ""}`}>▾</span>
        </button>
        {showArchive &&
          (archive.length === 0 ? (
            <Empty text="آرشیو خالی است" />
          ) : (
            <div className="card mt-3 divide-y divide-line overflow-hidden">
              {archive.map((o) => (
                <Link
                  key={o.id}
                  href={`/app/orders/${o.id}`}
                  className="flex items-center gap-3 p-3.5 opacity-80 transition-colors hover:bg-white/5 hover:opacity-100"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      o.status === "completed" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
                    }`}
                  >
                    <Icon name={o.status === "completed" ? "check" : "x"} size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{o.operatorName ?? o.title}</span>
                      <span className="shrink-0 text-[10px] text-muted">{faDate(o.updatedAt ?? o.createdAt)}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted">{ORDER_STATUS_FA[o.status] ?? o.status}</div>
                  </div>
                </Link>
              ))}
            </div>
          ))}
      </section>

      {/* دکمه شناور کار جدید — سمت چپ */}
      <Link
        href="/app/new"
        className="fixed bottom-20 left-4 z-30 flex items-center gap-2 rounded-full bg-accent px-5 py-3.5 font-bold text-white shadow-lg shadow-accent/20 transition-transform hover:scale-105 active:scale-95 md:bottom-8 md:left-8"
      >
        <Icon name="plus" size={18} />
        کار جدید
      </Link>
    </div>
  );
}
