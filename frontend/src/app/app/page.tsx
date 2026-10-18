"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { Empty, Spinner, PageHeader, ErrorState } from "@/components/ui";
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

/** نشانگر وضعیت آنلاین مخاطب */
function OnlineDot({
  id,
  fallback,
}: {
  id?: number | null;
  fallback?: boolean;
}) {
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
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    api
      .get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((e) => setError(e.message));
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

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (orders === null) return <Spinner />;

  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const archive = orders
    .filter((o) => ARCHIVED_STATUSES.includes(o.status))
    .sort((a, b) =>
      (b.updatedAt ?? b.createdAt ?? "").localeCompare(
        a.updatedAt ?? a.createdAt ?? "",
      ),
    );

  return (
    <div className="messenger-list-page mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="گفتگوها و سفارش‌ها"
        description={
          active.length
            ? `${active.length.toLocaleString("fa-IR")} سفارش در جریان دارید. گفتگوها و آخرین وضعیت را اینجا دنبال کنید.`
            : "یک خدمت انتخاب کنید و جزئیات را با اپراتور هماهنگ کنید."
        }
        actions={
          <Link href="/app/new" className="btn-primary">
            <Icon name="plus" size={16} />
            سفارش جدید
          </Link>
        }
      />
      {/* گفتگوهای فعال */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="chat" size={16} />
          گفتگوهای فعال ({active.length})
        </h2>
        {active.length === 0 ? (
          <Empty
            title="اولین سفارش شما از اینجا شروع می‌شود"
            text="خدمت موردنظر را انتخاب کنید؛ پس از پذیرش، گفتگوی اختصاصی شما با اپراتور باز می‌شود."
            icon="chat"
            action={
              <Link href="/app/new" className="btn-ghost btn-sm">
                انتخاب خدمت
                <Icon name="forward" size={14} />
              </Link>
            }
          />
        ) : (
          <div className="messenger-list-card card !p-0 divide-y divide-line overflow-hidden">
            {active.map((o) => (
              <Link
                key={o.id}
                href={`/app/orders/${o.id}`}
                className="messenger-list-row flex items-center gap-3 p-4 transition-colors hover:bg-ink/[0.04]"
              >
                <div className="messenger-avatar flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                  <span>{(o.operatorName ?? "آ").trim().slice(0, 1)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
                      {/* فقط نام اپراتور + نقطه آنلاین — بدون اطلاعات دیگر */}
                      <span className="truncate">
                        {o.operatorName ?? "در انتظار اپراتور…"}
                      </span>
                      {o.operatorId && (
                        <OnlineDot
                          id={o.operatorId}
                          fallback={o.operatorOnline}
                        />
                      )}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted">
                      {faDate(o.updatedAt ?? o.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="messenger-preview min-w-0 truncate text-xs text-muted">
                      {o.title || ORDER_STATUS_FA[o.status] || o.status}
                    </span>
                    {o.amount > 0 && (
                      <span className="shrink-0 text-xs font-bold text-warn">
                        {money(o.amount)}
                      </span>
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
          aria-expanded={showArchive}
          onClick={() => setShowArchive((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-sm font-bold text-muted"
        >
          <span className="flex items-center gap-2">
            <Icon name="archive" size={16} />
            آرشیو ({archive.length})
          </span>
          <span
            className={`transition-transform ${showArchive ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </button>
        {showArchive &&
          (archive.length === 0 ? (
            <Empty text="آرشیو خالی است" />
          ) : (
            <div className="messenger-list-card card mt-3 !p-0 divide-y divide-line overflow-hidden">
              {archive.map((o) => (
                <Link
                  key={o.id}
                  href={`/app/orders/${o.id}`}
                  className="messenger-list-row flex items-center gap-3 p-3.5 opacity-80 transition-colors hover:bg-ink/[0.04] hover:opacity-100"
                >
                  <div
                    className={`messenger-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      o.status === "completed"
                        ? "bg-success/10 text-success"
                        : "bg-danger/10 text-danger"
                    }`}
                  >
                    <span>{(o.operatorName ?? "آ").trim().slice(0, 1)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">
                        {o.operatorName ?? o.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted">
                        {faDate(o.updatedAt ?? o.createdAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      {ORDER_STATUS_FA[o.status] ?? o.status}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ))}
      </section>
    </div>
  );
}
