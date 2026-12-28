"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { requiresCustomerReview } from "@/lib/actionPresentation";
import { useAuth } from "@/lib/store";
import { usePresence } from "@/lib/presence";
import { normalizeSearch } from "@/lib/servicePresentation";
import { chatListDate, initials } from "@/lib/chatPresentation";
import {
  ACTIVE_STATUSES,
  ARCHIVED_STATUSES,
  ORDER_STATUS_FA,
  type Order,
} from "@/lib/types";
import Icon from "@/components/Icon";
import OrderConversation from "@/components/OrderConversation";
import { Empty, ErrorState, Spinner } from "@/components/ui";

type Folder = "all" | "active" | "archive";

function ConversationRow({
  order,
  selected,
  base,
  customer,
}: {
  order: Order;
  selected: boolean;
  base: string;
  customer: boolean;
}) {
  const userId = useAuth((state) => state.user?.id);
  const counterpartId = customer ? order.operatorId : order.customerId;
  const online = usePresence((state) =>
    counterpartId
      ? (state.online[counterpartId] ??
        (customer ? order.operatorOnline : order.customerOnline))
      : false,
  );
  const name =
    (customer ? order.operatorName : order.customerName) ||
    (customer ? "در انتظار اپراتور" : "مشتری آفاق");
  const preview =
    order.lastMessage ||
    ORDER_STATUS_FA[order.status] ||
    "برای مشاهدهٔ گفتگو باز کنید";
  const needsAction =
    customer && requiresCustomerReview(order.status);
  return (
    <Link
      href={`${base}?order=${order.id}`}
      scroll={false}
      className="inbox-conversation"
      aria-current={selected ? "page" : undefined}
      aria-label={`${name}، ${order.title || order.serviceTypeName || "درخواست"}، ${ORDER_STATUS_FA[order.status] || order.status}${needsAction ? "، نیازمند بررسی شما" : ""}`}
    >
      <span
        className="conversation-avatar"
        data-waiting={!counterpartId || undefined}
      >
        {counterpartId ? initials(name) : <Icon name="briefcase" size={24} />}
        {online && <i aria-label="آنلاین" />}
      </span>
      <span className="inbox-conversation-copy">
        <span className="inbox-row-top">
          <strong>{name}</strong>
          <time
            dateTime={
              order.lastMessageAt ||
              order.updatedAt ||
              order.createdAt ||
              undefined
            }
          >
            {chatListDate(
              order.lastMessageAt || order.updatedAt || order.createdAt,
            )}
          </time>
        </span>
        <span className="inbox-row-subject">
          {order.title ||
            order.serviceTypeName ||
            `درخواست ${order.id.toLocaleString("fa-IR")}`}
        </span>
        <span className="inbox-row-preview">
          <span>
            {order.lastMessageSenderId === userId ? "شما: " : ""}
            {preview}
          </span>
          {needsAction ? (
            <span className="inbox-action-label">نیازمند بررسی</span>
          ) : order.status === "completed" ? (
            <Icon name="check" size={14} />
          ) : null}
        </span>
      </span>
    </Link>
  );
}

function Workspace({ initialOrderId }: { initialOrderId?: number }) {
  const params = useSearchParams();
  const user = useAuth((state) => state.user);
  const customer = user?.role === "customer";
  const base = customer ? "/app" : "/operator/jobs";
  const rawId = params.get("order");
  const selectedId =
    initialOrderId || (rawId && /^\d+$/.test(rawId) ? Number(rawId) : null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<Folder>("all");
  const load = useCallback(() => {
    setError("");
    api
      .get<Order[]>("/api/orders/mine")
      .then(setOrders)
      .catch((event) => setError(event.message));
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
      "afagh:socket:reconnected",
      "afagh:inbox:refresh",
    ];
    events.forEach((event) => window.addEventListener(event, load));
    return () =>
      events.forEach((event) => window.removeEventListener(event, load));
  }, [load]);
  useEffect(() => {
    setFolder("all");
  }, [selectedId]);

  const visible = useMemo(
    () =>
      (orders || [])
        .filter(
          (order) =>
            customer ||
            !["delivered", "completed", "disputed"].includes(order.status),
        )
        .sort((a, b) =>
          (b.lastMessageAt || b.updatedAt || b.createdAt || "").localeCompare(
            a.lastMessageAt || a.updatedAt || a.createdAt || "",
          ),
        ),
    [orders, customer],
  );
  const active = visible.filter((order) =>
    ACTIVE_STATUSES.includes(order.status),
  );
  const archive = visible.filter((order) =>
    ARCHIVED_STATUSES.includes(order.status),
  );
  const list = (
    folder === "active" ? active : folder === "archive" ? archive : visible
  ).filter((order) =>
    normalizeSearch(
      `${order.id} ${order.title} ${order.serviceTypeName || ""} ${order.customerName || ""} ${order.operatorName || ""} ${order.lastMessage || ""}`,
    ).includes(normalizeSearch(query)),
  );

  return (
    <div
      className={`conversation-workspace ${selectedId ? "has-selected-order" : ""}`}
    >
      <section className="inbox-pane" aria-label="فهرست گفتگوها">
        <header className="inbox-header">
          <div>
            <h2>
              گفتگوها<span>{visible.length.toLocaleString("fa-IR")}</span>
            </h2>
          </div>
          <Link
            href={customer ? "/app/new" : "/operator"}
            className="inbox-new-conversation"
            aria-label={customer ? "ثبت درخواست جدید" : "دریافت درخواست جدید"}
            title={customer ? "ثبت درخواست جدید" : "دریافت درخواست جدید"}
          >
            <Icon name="pencil" size={21} />
          </Link>
        </header>
        <label className="inbox-search">
          <Icon name="search" size={19} />
          <span className="sr-only">جستجو در گفتگوها</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجوی گفتگو یا درخواست..."
          />
        </label>
        <div
          className="inbox-folders"
          role="group"
          aria-label="دسته‌بندی گفتگوها"
        >
          {(
            [
              { value: "all", label: "همه", count: visible.length },
              { value: "active", label: "در جریان", count: active.length },
              { value: "archive", label: "بایگانی", count: archive.length },
            ] as const
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={folder === item.value}
              onClick={() => setFolder(item.value)}
            >
              {item.label}
              <span>{item.count.toLocaleString("fa-IR")}</span>
            </button>
          ))}
        </div>
        <div className="inbox-conversations">
          {error ? (
            <ErrorState message={error} onRetry={load} />
          ) : orders === null ? (
            <div
              className="inbox-skeleton"
              role="status"
              aria-label="در حال دریافت گفتگوها"
            >
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index}>
                  <i />
                  <span>
                    <b />
                    <small />
                  </span>
                </div>
              ))}
            </div>
          ) : list.length ? (
            list.map((order) => (
              <ConversationRow
                key={order.id}
                order={order}
                selected={selectedId === order.id}
                customer={customer}
                base={base}
              />
            ))
          ) : (
            <Empty
              icon={query ? "search" : "chat"}
              title={query ? "گفتگویی پیدا نشد" : "هنوز گفتگویی ندارید"}
              text={
                query
                  ? "نام، شمارهٔ درخواست یا عبارت دیگری را جستجو کنید."
                  : customer
                    ? "با ثبت یک درخواست، گفتگوی اختصاصی شما از همین‌جا شروع می‌شود."
                    : "بعد از پذیرش درخواست، گفتگوی آن را اینجا خواهید دید."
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
                ) : (
                  <Link
                    className="btn-primary btn-sm"
                    href={customer ? "/app/new" : "/operator"}
                  >
                    {customer ? "ثبت درخواست" : "دریافت درخواست"}
                  </Link>
                )
              }
            />
          )}
        </div>
        <Link className="inbox-support" href="/support-center">
          <span>
            <Icon name="headset" size={21} />
          </span>
          <div>
            <strong>پشتیبانی آفاق</strong>
            <small>برای ادامهٔ مسیر، کنار شما هستیم</small>
          </div>
          <Icon name="forward" size={15} />
        </Link>
      </section>
      <section className="conversation-pane" aria-label="گفتگوی درخواست">
        {selectedId ? (
          <OrderConversation key={selectedId} orderId={selectedId} embedded />
        ) : (
          <div className="inbox-welcome">
            <div className="inbox-welcome-art" aria-hidden="true">
              <span className="welcome-chat-line">
                <Icon name="chat" size={20} />
                <i />
                <i />
              </span>
              <span className="welcome-brand">
                <Image src="/afagh-logo.png" alt="" width={84} height={84} />
              </span>
              <span className="welcome-document-line">
                <Icon name="doc" size={20} />
                <i />
                <Icon name="check" size={16} />
              </span>
            </div>
            <span className="inbox-welcome-eyebrow">
              همهٔ جزئیات، در یک گفتگو
            </span>
            <h2>از همین‌جا با هم پیش می‌رویم.</h2>
            <p>
              یک گفتگو را انتخاب کنید تا پیام‌ها، مدارک و فاکتور درخواست را
              یک‌جا ببینید.
            </p>
            {customer && (
              <Link href="/app/new" className="btn-primary">
                <Icon name="plus" size={17} />
                ثبت درخواست
              </Link>
            )}
            <span className="inbox-welcome-footnote">
              <Icon name="lock" size={14} />
              گفتگوی هر درخواست در حساب شما باقی می‌ماند.
            </span>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ConversationWorkspace(props: {
  initialOrderId?: number;
}) {
  return (
    <Suspense fallback={<Spinner label="در حال آماده‌سازی گفتگوها..." />}>
      <Workspace {...props} />
    </Suspense>
  );
}
