"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import {
  Empty,
  Spinner,
  StatusBadge,
  FilterTabs,
  ErrorState,
  StatCard,
} from "@/components/ui";
import Icon from "@/components/Icon";
import OrderConversation from "@/components/OrderConversation";
import { isOnline, usePresence } from "@/lib/presence";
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
  const connected = isOnline(online, id) || !!fallback;
  return (
    <span
      title={connected ? "آنلاین" : "آفلاین"}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${connected ? "bg-success" : "bg-muted/40"}`}
    />
  );
}

function CustomerJobsContent() {
  const searchParams = useSearchParams();
  const user = useAuth((state) => state.user);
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
  const needsAction = active.filter((order) =>
    ["invoiced", "delivered"].includes(order.status),
  );
  const list = (tab === "active" ? active : archive).filter((order) =>
    normalizeSearch(
      `${order.title} ${order.serviceTypeName} ${order.operatorName ?? ""} ${order.id}`,
    ).includes(normalizeSearch(query)),
  );

  const orderList = (
    <>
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
              ) : tab === "active" ? (
                <Link href="/app/new" className="btn-primary btn-sm">
                  <Icon name="plus" size={15} />
                  ثبت درخواست جدید
                </Link>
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
                {["invoiced", "delivered"].includes(order.status) && (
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
    return (
      <div className="operator-jobs-workspace customer-jobs-workspace has-selected-order">
        <section className="operator-jobs-list-pane">
          <div className="customer-orders-heading">
            <div>
              <h1>درخواست‌های من</h1>
              <p>هر کار، با تمام جزئیات و گفتگوهایش.</p>
            </div>
            <Link
              href="/app/new"
              className="btn-primary btn-sm btn-icon"
              aria-label="ثبت درخواست جدید"
            >
              <Icon name="plus" size={16} />
            </Link>
          </div>
          {orderList}
        </section>
        <section
          className="operator-jobs-chat-pane customer-jobs-chat-pane"
          aria-label="گفتگوی درخواست"
        >
          <Link
            href="/app"
            className="customer-jobs-back btn-ghost btn-sm"
            scroll={false}
          >
            <Icon name="back" size={15} />
            برگشت به درخواست‌ها
          </Link>
          <OrderConversation
            key={selectedOrderId}
            orderId={selectedOrderId}
            embedded
          />
        </section>
      </div>
    );

  return (
    <div className="customer-dashboard">
      <header className="customer-welcome">
        <div>
          <span className="eyebrow">به فضای کارتان خوش آمدید</span>
          <h1>
            سلام، {user?.fullName?.trim().split(/\s+/)[0] || "همراه آفاق"}
            <span className="text-accent">.</span>
          </h1>
          <p>
            {needsAction.length > 0
              ? `${needsAction.length.toLocaleString("fa-IR")} درخواست منتظر اقدام شماست؛ فاکتور یا نتیجه را در گفتگوی آن بررسی کنید.`
              : "کارهای اداری‌تان را از همین‌جا شروع و پیگیری کنید. ما همراه شما هستیم."}
          </p>
        </div>
        <span className="welcome-symbol" aria-hidden="true">
          <Icon name="sparkles" size={38} />
        </span>
      </header>
      <div className="customer-stats">
        <StatCard
          label="همهٔ درخواست‌ها"
          value={orders.length.toLocaleString("fa-IR")}
          icon="box"
        />
        <StatCard
          label="در جریان"
          value={active.length.toLocaleString("fa-IR")}
          icon="clock"
        />
        <StatCard
          label="نیاز به اقدام شما"
          value={needsAction.length.toLocaleString("fa-IR")}
          icon="bell"
        />
        <StatCard
          label="انجام‌شده"
          value={orders
            .filter((order) => order.status === "completed")
            .length.toLocaleString("fa-IR")}
          icon="check"
        />
      </div>
      <div className="customer-overview-grid">
        <section className="customer-orders-panel" aria-label="درخواست‌های من">
          <div className="customer-orders-heading">
            <div>
              <h2>درخواست‌های من</h2>
              <p>آخرین وضعیت و گفتگوی هر درخواست</p>
            </div>
            <Link href="/app/new" className="btn-primary btn-sm">
              <Icon name="plus" size={15} />
              درخواست جدید
            </Link>
          </div>
          {orderList}
        </section>
        <aside className="customer-overview-aside">
          <div className="customer-guide-card">
            <span className="service-icon">
              <Icon name="sparkles" size={25} />
            </span>
            <span>وقتتان را برای خودتان نگه دارید</span>
            <h2>کار بعدی را به آفاق بسپارید.</h2>
            <p>
              خدمت را انتخاب کنید و جزئیات را با اپراتور در میان بگذارید. هزینه
              پیش از شروع کار مشخص می‌شود.
            </p>
            <Link href="/app/new" className="btn-primary">
              انتخاب خدمت
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          <div className="customer-quick-links">
            {[
              {
                href: "/app/vault",
                icon: "archive",
                title: "بانک مدارک",
                body: "مدارکتان را یک‌بار ذخیره کنید",
              },
              {
                href: "/app/wallet",
                icon: "wallet",
                title: "کیف پول",
                body: "موجودی و ریز تراکنش‌ها",
              },
              {
                href: "/support-center",
                icon: "headset",
                title: "پشتیبانی",
                body: "برای ادامهٔ مسیر کمک بگیرید",
              },
            ].map((link) => (
              <Link href={link.href} key={link.href}>
                <Icon name={link.icon} size={19} />
                <span>
                  <strong>{link.title}</strong>
                  <small>{link.body}</small>
                </span>
                <Icon name="forward" size={14} />
              </Link>
            ))}
          </div>
        </aside>
      </div>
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
