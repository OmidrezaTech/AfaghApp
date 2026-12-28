"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { requiresCustomerReview } from "@/lib/actionPresentation";
import {
  Empty,
  Spinner,
  StatusBadge,
  FilterTabs,
  ErrorState,
} from "@/components/ui";
import Icon from "@/components/Icon";
import PageHeading from "@/components/PageHeading";
import ConversationWorkspace from "@/components/messenger/ConversationWorkspace";
import { usePresence } from "@/lib/presence";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  type Order,
  money,
  faDate,
} from "@/lib/types";

type Tab = "active" | "archive";

function OperatorDot({
  id,
  fallback,
}: {
  id?: number | null;
  fallback?: boolean;
}) {
  const online = usePresence((state) => state.online);
  const connected = id ? (online[id] ?? !!fallback) : false;
  return (
    <span
      title={connected ? "آنلاین" : "آفلاین"}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${connected ? "bg-success" : "bg-muted/40"}`}
    />
  );
}

function CustomerJobsContent() {
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const orderParam = searchParams.get("order");
  const selectedOrderId =
    orderParam && /^\d+$/.test(orderParam) ? Number(orderParam) : null;

  const load = useCallback(() => {
    setError("");
    api
      .get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((event) => {
        setError(event.message);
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
      "afagh:inbox:refresh",
      "afagh:socket:reconnected",
    ];
    events.forEach((event) => window.addEventListener(event, load));
    return () =>
      events.forEach((event) => window.removeEventListener(event, load));
  }, [load]);

  useEffect(() => {
    const selected = orders?.find((order) => order.id === selectedOrderId);
    if (selected)
      setTab(ACTIVE_STATUSES.includes(selected.status) ? "active" : "archive");
  }, [orders, selectedOrderId]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!orders) return <Spinner />;

  const byLatest = (a: Order, b: Order) =>
    (b.updatedAt ?? b.createdAt ?? "").localeCompare(
      a.updatedAt ?? a.createdAt ?? "",
    );
  const active = orders
    .filter((order) => ACTIVE_STATUSES.includes(order.status))
    .sort(byLatest);
  const archive = orders
    .filter((order) => ARCHIVED_STATUSES.includes(order.status))
    .sort(byLatest);
  const awaitingAction = active.filter((order) => requiresCustomerReview(order.status));
  const list = (tab === "active" ? active : archive).filter((order) =>
    normalizeSearch(
      `${order.title} ${order.serviceTypeName} ${order.operatorName ?? ""} ${order.id}`,
    ).includes(normalizeSearch(query)),
  );

  const orderList = (
    <>
      <div className="customer-orders-toolbar">
        <FilterTabs
          value={tab}
          onChange={setTab}
          label="وضعیت درخواست‌ها"
          items={[
            {
              value: "active",
              label: `در جریان (${active.length.toLocaleString("fa-IR")})`,
            },
            {
              value: "archive",
              label: `آرشیو (${archive.length.toLocaleString("fa-IR")})`,
            },
          ]}
        />
        <label className="customer-list-search">
          <Icon name="search" size={17} />
          <span className="sr-only">جستجو در درخواست‌ها</span>
          <input
            type="search"
            placeholder="جستجوی نام خدمت یا شمارهٔ درخواست..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div
        className={
          selectedOrderId ? "operator-jobs-list-scroll" : "customer-order-list"
        }
      >
        {list.length === 0 ? (
          <Empty
            icon={query ? "search" : "briefcase"}
            title={
              query
                ? "درخواستی پیدا نشد"
                : tab === "active"
                  ? "برای اولین کار آماده‌اید؟"
                  : "هنوز درخواستی بایگانی نشده"
            }
            text={
              query
                ? "عبارت دیگری را امتحان کنید یا جستجو را پاک کنید."
                : tab === "active"
                  ? "خدمت موردنیازتان را انتخاب کنید؛ ادامهٔ مسیر را در گفتگوی اختصاصی پیش می‌بریم."
                  : "درخواست‌های تمام‌شده و لغوشده را اینجا خواهید دید."
            }
            action={
              query ? (
                <button
                  className="btn-ghost btn-sm"
                  type="button"
                  onClick={() => setQuery("")}
                >
                  پاک کردن جستجو
                </button>
              ) : undefined
            }
          />
        ) : (
          list.map((order) => (
            <Link
              key={order.id}
              href={`/app?order=${order.id}`}
              aria-current={selectedOrderId === order.id ? "page" : undefined}
              scroll={false}
              className="customer-order-row"
              data-action-needed={requiresCustomerReview(order.status)}
            >
              <span className="service-icon">
                <Icon
                  name={serviceIcon(order.serviceTypeName || order.title || "")}
                  size={22}
                />
              </span>
              <div className="customer-order-info">
                <div className="customer-order-title">
                  <strong>
                    {order.title ||
                      order.serviceTypeName ||
                      `درخواست ${order.id.toLocaleString("fa-IR")}`}
                  </strong>
                  <StatusBadge status={order.status} />
                </div>
                <div className="customer-order-meta">
                  <span>
                    {order.operatorId && (
                      <OperatorDot
                        id={order.operatorId}
                        fallback={order.operatorOnline}
                      />
                    )}
                    {order.operatorName || "در انتظار پذیرش متخصص"}
                  </span>
                  <span>شمارهٔ {order.id.toLocaleString("fa-IR")}</span>
                  <span>{faDate(order.updatedAt ?? order.createdAt)}</span>
                </div>
              </div>
              <div className="customer-order-price">
                {order.amount > 0 ? money(order.amount) : "در انتظار فاکتور"}
                {requiresCustomerReview(order.status) && (
                  <small>
                    {order.status === "invoiced"
                      ? "بررسی و پرداخت فاکتور"
                      : "بررسی و تأیید نتیجه"}
                  </small>
                )}
              </div>
              <Icon name="forward" size={16} className="text-muted" />
            </Link>
          ))
        )}
      </div>
    </>
  );

  if (selectedOrderId)
    return <ConversationWorkspace initialOrderId={selectedOrderId} />;

  return (
    <div className="customer-dashboard customer-dashboard-simple">
      <PageHeading icon="dashboard">داشبورد</PageHeading>
      {awaitingAction.length > 0 && (
        <section className="customer-action-queue" aria-label="درخواست‌های نیازمند بررسی">
          <div>
            <Icon name="clock" size={22} />
            <span><strong>{awaitingAction.length.toLocaleString("fa-IR")} درخواست نیازمند بررسی شماست</strong><br /><span className="text-sm text-muted">فاکتور یا نتیجه خدمت را در پرونده بررسی کنید.</span></span>
          </div>
          <Link href={`/app?order=${awaitingAction[0].id}`} className="btn-ghost" scroll={false}>بررسی درخواست</Link>
        </section>
      )}
      <section className="customer-orders-panel" aria-label="درخواست‌های من">
        <div className="customer-orders-heading">
          <h2>درخواست‌های من</h2>
          <span className="dashboard-request-count">
            {orders.length.toLocaleString("fa-IR")}
          </span>
        </div>
        {orderList}
      </section>
    </div>
  );
}

export default function CustomerHome() {
  return (
    <Suspense fallback={<Spinner />}>
      <CustomerJobsContent />
    </Suspense>
  );
}
