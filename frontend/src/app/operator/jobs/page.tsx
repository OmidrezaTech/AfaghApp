"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Empty,
  Spinner,
  StatusBadge,
  FilterTabs,
  ErrorState,
} from "@/components/ui";
import { isOnline, usePresence } from "@/lib/presence";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  ORDER_STATUS_FA,
  faDate,
  money,
  type Order,
} from "@/lib/types";
import OrderConversation from "@/components/OrderConversation";

/** نقطه آنلاین مشتری (زنده) */
function CustomerDot({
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

type Tab = "active" | "archive";

/** کارهای اپراتور: تب «در جریان» + تب «آرشیو» */
function OperatorJobsContent() {
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("active");
  const orderParam = searchParams.get("order");
  const selectedOrderId = orderParam && /^\d+$/.test(orderParam) ? Number(orderParam) : null;

  const load = useCallback(() => {
    setError("");
    api
      .get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((e) => {
        setError(e.message);
        setOrders([]);
      });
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

  useEffect(() => {
    const selected = orders?.find((order) => order.id === selectedOrderId);
    if (selected && ARCHIVED_STATUSES.includes(selected.status)) setTab("archive");
    if (selected && ACTIVE_STATUSES.includes(selected.status)) setTab("active");
  }, [orders, selectedOrderId]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!orders) return <Spinner />;

  // برای حفاظت از اطلاعات و فایل‌های شخصی مشتری، کارهای تحویل‌شده، تکمیل‌شده
  // و در حال شکایت در فهرست اپراتور نمایش داده نمی‌شوند. دسترسی از پرونده شکایت
  // برای بررسی اختلاف همچنان برقرار است.
  const operatorVisibleOrders = orders.filter(
    (o) => !["delivered", "completed", "disputed"].includes(o.status),
  );
  const active = operatorVisibleOrders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const archive = operatorVisibleOrders
    .filter((o) => ARCHIVED_STATUSES.includes(o.status))
    .sort((a, b) =>
      (b.updatedAt ?? b.createdAt ?? "").localeCompare(
        a.updatedAt ?? a.createdAt ?? "",
      ),
    );

  const list = tab === "active" ? active : archive;
  const earned = orders
    .filter((o) => o.status === "completed")
    .reduce((s, o) => s + (o.operatorAmount ?? 0), 0);

  return (
    <div className={`operator-jobs-workspace ${selectedOrderId ? "has-selected-order" : ""}`}>
      <section className="operator-jobs-list-pane">
        <div className="operator-jobs-list-header">
          <div>
            <h1 className="page-title">کارهای من</h1>
            <p className="mt-1 text-xs text-muted">گفتگوی هر کار در همین صفحه باز می‌شود.</p>
          </div>
          <div className="messenger-summary-card card px-3 py-1.5 text-xs">
            <span className="text-success font-bold">{money(earned)}</span>
            <span className="text-muted"> درآمد تکمیل‌شده</span>
          </div>
        </div>

        <FilterTabs
          value={tab}
          onChange={setTab}
          label="وضعیت کارها"
          items={[
            { value: "active", label: `در جریان (${active.length.toLocaleString("fa-IR")})` },
            { value: "archive", label: `آرشیو (${archive.length.toLocaleString("fa-IR")})` },
          ]}
        />

        <div className="operator-jobs-list-scroll">
          {list.length === 0 ? (
            <Empty text={tab === "active" ? "کاری در جریان ندارید" : "آرشیو خالی است"} />
          ) : (
            <div className="messenger-list-card card !p-0 divide-y divide-line overflow-hidden">
              {list.map((o) => (
                <Link
                  key={o.id}
                  href={`/operator/jobs?order=${o.id}`}
                  aria-current={selectedOrderId === o.id ? "page" : undefined}
                  scroll={false}
                  className="messenger-list-row flex items-center gap-3 p-4 transition-colors hover:bg-ink/[0.04]"
                >
                  <div className={`messenger-avatar flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tab === "active" ? "bg-accent/10 text-accent" : "bg-success/10 text-success"}`}>
                    <span>{(o.customerName ?? "مشتری").trim().slice(0, 1)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
                        <span className="truncate">{o.customerName ?? `مشتری #${o.customerId}`}</span>
                        {tab === "active" && <CustomerDot id={o.customerId} fallback={o.customerOnline} />}
                      </span>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="messenger-preview min-w-0 truncate text-xs text-muted">
                        {o.title || ORDER_STATUS_FA[o.status] || o.status} · {faDate(o.updatedAt ?? o.createdAt)}
                      </span>
                      <span className="shrink-0 text-xs font-bold text-success">{money(o.operatorAmount || o.amount)}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="operator-jobs-chat-pane" aria-label="گفتگوی سفارش">
        {selectedOrderId ? (
          <OrderConversation key={selectedOrderId} orderId={selectedOrderId} embedded />
        ) : (
          <div className="operator-jobs-chat-placeholder">
            <span className="operator-jobs-chat-placeholder-icon">گفتگو</span>
            <strong>یک کار را برای باز کردن گفتگو انتخاب کنید</strong>
            <span>فهرست کارها و پیام‌های همان سفارش، کنار هم در دسترس هستند.</span>
          </div>
        )}
      </section>
    </div>
  );
}

export default function OperatorJobs() {
  return (
    <Suspense fallback={<Spinner />}>
      <OperatorJobsContent />
    </Suspense>
  );
}
