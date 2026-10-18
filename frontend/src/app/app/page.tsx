"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { Empty, Spinner, StatusBadge, FilterTabs, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import OrderConversation from "@/components/OrderConversation";
import { isOnline, usePresence } from "@/lib/presence";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  ORDER_STATUS_FA,
  faDate,
  money,
  type Order,
} from "@/lib/types";

function OperatorDot({ id, fallback }: { id?: number | null; fallback?: boolean }) {
  const online = usePresence((state) => state.online);
  const isOn = isOnline(online, id) || !!fallback;
  return (
    <span
      title={isOn ? "آنلاین" : "آفلاین"}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-panel ${isOn ? "bg-success" : "bg-muted/40"}`}
    />
  );
}

type Tab = "active" | "archive";

function CustomerJobsContent() {
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("active");
  const orderParam = searchParams.get("order");
  const selectedOrderId = orderParam && /^\d+$/.test(orderParam) ? Number(orderParam) : null;

  const load = useCallback(() => {
    setError("");
    api.get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((e) => {
        setError(e.message);
        setOrders([]);
      });
  }, []);

  useEffect(() => {
    load();
    const events = [
      "afagh:order:status",
      "afagh:order:accepted",
      "afagh:order:new",
      "afagh:order:released",
      "afagh:order:cancelled",
      "afagh:message:new",
    ];
    events.forEach((event) => window.addEventListener(event, load));
    return () => events.forEach((event) => window.removeEventListener(event, load));
  }, [load]);

  useEffect(() => {
    const selected = orders?.find((order) => order.id === selectedOrderId);
    if (!selected) return;
    setTab(ACTIVE_STATUSES.includes(selected.status) ? "active" : "archive");
  }, [orders, selectedOrderId]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!orders) return <Spinner />;

  const active = orders.filter((order) => ACTIVE_STATUSES.includes(order.status));
  const archive = orders
    .filter((order) => ARCHIVED_STATUSES.includes(order.status))
    .sort((a, b) => (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? ""));
  const list = tab === "active" ? active : archive;

  return (
    <div className={`operator-jobs-workspace customer-jobs-workspace ${selectedOrderId ? "has-selected-order" : ""}`}>
      <section className="operator-jobs-list-pane">
        <div className="operator-jobs-list-header customer-jobs-list-header">
          <div>
            <h1 className="page-title">کارهای من</h1>
            <p className="mt-1 text-xs text-muted">گفتگوی هر درخواست در همین صفحه باز می‌شود.</p>
          </div>
          <Link href="/app/new" className="btn-primary btn-sm customer-jobs-create">
            <Icon name="plus" size={15} />
            ایجاد درخواست
          </Link>
        </div>

        <FilterTabs
          value={tab}
          onChange={setTab}
          label="وضعیت درخواست‌ها"
          items={[
            { value: "active", label: `در جریان (${active.length.toLocaleString("fa-IR")})` },
            { value: "archive", label: `آرشیو (${archive.length.toLocaleString("fa-IR")})` },
          ]}
        />

        <div className="operator-jobs-list-scroll">
          {list.length === 0 ? (
            <Empty
              text={tab === "active" ? "درخواستی در جریان ندارید" : "آرشیو خالی است"}
              action={tab === "active" ? (
                <Link href="/app/new" className="btn-ghost btn-sm">
                  <Icon name="plus" size={14} /> درخواست تازه ثبت کنید
                </Link>
              ) : undefined}
            />
          ) : (
            <div className="messenger-list-card card !p-0 divide-y divide-line overflow-hidden">
              {list.map((order) => (
                <Link
                  key={order.id}
                  href={`/app?order=${order.id}`}
                  aria-current={selectedOrderId === order.id ? "page" : undefined}
                  scroll={false}
                  className="messenger-list-row flex items-center gap-3 p-4 transition-colors hover:bg-ink/[0.04]"
                >
                  <div className={`messenger-avatar flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tab === "active" ? "bg-accent/10 text-accent" : "bg-success/10 text-success"}`}>
                    <span>{(order.operatorName ?? "آ").trim().slice(0, 1)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
                        <span className="truncate">{order.operatorName ?? "در انتظار اپراتور"}</span>
                        {tab === "active" && order.operatorId && <OperatorDot id={order.operatorId} fallback={order.operatorOnline} />}
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="messenger-preview min-w-0 truncate text-xs text-muted">
                        {order.title || ORDER_STATUS_FA[order.status] || order.status} · {faDate(order.updatedAt ?? order.createdAt)}
                      </span>
                      {order.amount > 0 && <span className="shrink-0 text-xs font-bold">{money(order.amount)}</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="operator-jobs-chat-pane customer-jobs-chat-pane" aria-label="گفتگوی درخواست">
        {selectedOrderId ? (
          <>
            <Link href="/app" className="customer-jobs-back btn-ghost btn-sm" scroll={false}>
              <Icon name="arrow" size={15} /> برگشت به کارهای من
            </Link>
            <OrderConversation key={selectedOrderId} orderId={selectedOrderId} embedded />
          </>
        ) : (
          <div className="operator-jobs-chat-placeholder">
            <span className="operator-jobs-chat-placeholder-icon">گفتگو</span>
            <strong>یک درخواست را برای باز کردن گفتگو انتخاب کنید</strong>
            <span>فهرست درخواست‌ها و گفتگوی هرکدام کنار هم در دسترس است.</span>
          </div>
        )}
      </section>
    </div>
  );
}

export default function CustomerHome() {
  return <Suspense fallback={<Spinner />}><CustomerJobsContent /></Suspense>;
}
