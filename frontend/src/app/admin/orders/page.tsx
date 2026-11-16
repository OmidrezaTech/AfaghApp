"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import {
  Alert,
  Empty,
  Spinner,
  StatusBadge,
  PageHeader,
  Pagination,
} from "@/components/ui";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import { ORDER_STATUS_FA } from "@/lib/types";
import { faDate, money } from "@/lib/types";

interface Row {
  id: number;
  customerId: number;
  operatorId: number | null;
  categoryName: string | null;
  status: string;
  amount: number;
  commission: number;
  rating: number | null;
  createdAt: string | null;
}

function OrdersView() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [chatOf, setChatOf] = useState<number | null>(null);
  const [chat, setChat] = useState<any[] | null>(null);
  const sp = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");

  const load = () => {
    setError("");
    api
      .get<Row[]>("/api/admin/orders")
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  };

  useEffect(() => {
    load();
    // real-time: تغییر وضعیت سفارش/سفارش جدید/رخداد تیم → رفرش فوری لیست
    const onRefresh = () => load();
    window.addEventListener("afagh:order:status", onRefresh);
    window.addEventListener("afagh:order:new", onRefresh);
    window.addEventListener("afagh:staff:refresh", onRefresh);
    return () => {
      window.removeEventListener("afagh:order:status", onRefresh);
      window.removeEventListener("afagh:order:new", onRefresh);
      window.removeEventListener("afagh:staff:refresh", onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // پیام جدید در چت سفارشِ باز → رفرش مودال چت
  useEffect(() => {
    if (chatOf === null) return;
    const onMsg = () =>
      api
        .get<any[]>(`/api/admin/orders/${chatOf}/chat`)
        .then(setChat)
        .catch(() => {});
    window.addEventListener("afagh:message:new", onMsg);
    return () => window.removeEventListener("afagh:message:new", onMsg);
  }, [chatOf]);

  // باز کردن چت از لینک پنل گفتگوها (?chat=orderId)
  useEffect(() => {
    const c = sp.get("chat");
    if (c) openChat(Number(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const openChat = async (orderId: number) => {
    setChatOf(orderId);
    setChat(null);
    setChatError("");
    try {
      setChat(await api.get<any[]>(`/api/admin/orders/${orderId}/chat`));
    } catch (e: any) {
      setChatError(e.message);
      setChat([]);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [query, status]);
  const filtered = useMemo(
    () =>
      (rows ?? []).filter(
        (order) =>
          (!status || order.status === status) &&
          (!query.trim() ||
            `${order.id} ${order.categoryName ?? ""} ${order.customerId} ${order.operatorId ?? ""}`.includes(
              query.trim(),
            )),
      ),
    [rows, status, query],
  );
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 20)),
  );
  const shown = filtered.slice((currentPage - 1) * 20, currentPage * 20);
  return (
    <div className="space-y-5">
      <PageHeader
        title="سفارش‌ها"
        description="پیگیری وضعیت خدمات، مبالغ و گفتگوهای هر سفارش."
        actions={
          <button type="button" className="btn-ghost btn-sm" onClick={load}>
            <Icon name="refresh" size={14} />
            تازه‌سازی
          </button>
        }
      />
      <div className="filter-bar">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            className="input !pr-9"
            aria-label="جستجوی سفارش"
            placeholder="شماره سفارش، دسته یا شناسه کاربر..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select
          className="input !w-auto"
          aria-label="وضعیت سفارش"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(ORDER_STATUS_FA).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="mr-auto text-xs text-muted">
          {filtered.length.toLocaleString("fa-IR")} سفارش
        </span>
      </div>
      {error && (
        <Alert>
          {error}
          <button type="button" className="mr-2 underline" onClick={load}>
            تلاش دوباره
          </button>
        </Alert>
      )}
      {!rows ? (
        <Spinner />
      ) : (
        <div className="table-surface">
          <div
            className="table-scroll"
            role="region"
            aria-label="جدول سفارش‌ها"
            tabIndex={0}
          >
            <table className="data-table min-w-[720px]">
              <caption className="sr-only">فهرست سفارش‌ها و مبالغ</caption>
              <thead>
                <tr>
                  <th scope="col">سفارش</th>
                  <th scope="col">دسته خدمت</th>
                  <th scope="col">مبلغ</th>
                  <th scope="col">کمیسیون</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">تاریخ ثبت</th>
                  <th scope="col">
                    <span className="sr-only">گفتگو</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <bdi dir="ltr" className="text-xs font-medium text-muted">
                        #{order.id}
                      </bdi>
                    </td>
                    <td className="font-medium">{order.categoryName ?? "—"}</td>
                    <td>{money(order.amount)}</td>
                    <td className="text-muted">{money(order.commission)}</td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="text-xs text-muted">
                      {faDate(order.createdAt)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-quiet btn-sm"
                        onClick={() => openChat(order.id)}
                        aria-label={`مشاهده گفتگوی سفارش ${order.id}`}
                      >
                        <Icon name="chat" size={15} />
                        گفتگو
                      </button>
                    </td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={7}>
                      <Empty
                        icon="box"
                        title="سفارشی یافت نشد"
                        text={
                          query || status
                            ? "جستجو یا فیلتر وضعیت را تغییر دهید."
                            : "سفارش‌های جدید در این بخش نمایش داده می‌شوند."
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={currentPage}
            total={filtered.length}
            onChange={setPage}
          />
        </div>
      )}
      <Dialog
        open={chatOf !== null}
        onClose={() => setChatOf(null)}
        title={`گفتگوی سفارش #${chatOf}`}
      >
        <div className="dialog-body">
          {chatError && <Alert>{chatError}</Alert>}
          {chat === null ? (
            <Spinner />
          ) : !chat.length ? (
            <Empty icon="chat" text="هنوز پیامی در این گفتگو ثبت نشده است." />
          ) : (
            <div className="space-y-3">
              {chat.map((message) => (
                <div
                  key={message.id}
                  className="rounded-lg border border-line bg-bg p-3.5 text-sm"
                >
                  <div className="mb-1.5 text-[13px] text-muted">
                    کاربر #{message.senderId} · {faDate(message.createdAt)}
                  </div>
                  <p className="whitespace-pre-wrap break-words">
                    {message.body}
                  </p>
                  {message.fileUrl && (
                    <a
                      href={fileUrl(message.fileUrl) ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 flex items-center gap-1 text-xs text-accent underline"
                    >
                      <Icon name="clip" size={14} />
                      فایل پیوست
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}

export default function AdminOrders() {
  return (
    <Suspense fallback={<Spinner />}>
      <OrdersView />
    </Suspense>
  );
}
