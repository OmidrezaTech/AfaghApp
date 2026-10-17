"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import ChatBox from "@/components/ChatBox";
import ComplaintDialog from "@/components/ComplaintDialog";
import InvoiceDialog from "@/components/InvoiceDialog";
import RatingDialog from "@/components/RatingDialog";
import CustomerRatingDialog from "@/components/CustomerRatingDialog";
import { Alert, Spinner, StatusBadge, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import { usePresence, isOnline } from "@/lib/presence";
import { ORDER_STATUS_FA, faDate, type Order } from "@/lib/types";

function ConversationList({ activeId, isCustomer }: { activeId: string; isCustomer: boolean }) {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => { api.get<Order[]>("/api/orders/mine").then(setOrders).catch(() => setOrders([])); }, []);
  const visible = isCustomer ? orders : orders.filter((o) => !["delivered", "completed", "disputed"].includes(o.status));
  return <aside className="hidden lg:block">
    <div className="card sticky top-4 !p-0 overflow-hidden">
      <div className="border-b border-line px-4 py-3"><b className="text-sm">گفتگوهای سفارش</b><p className="mt-1 text-xs text-muted">برای جابه‌جایی بین کارها</p></div>
      <div className="max-h-[72vh] overflow-y-auto divide-y divide-line">
        {visible.map((o) => <Link key={o.id} href={`/app/orders/${o.id}`} className={`block p-3 transition-colors hover:bg-ink/[.04] ${String(o.id) === activeId ? "bg-ink/[.07]" : ""}`}>
          <span className="block truncate text-sm font-bold">{o.title || `سفارش #${o.id}`}</span>
          <span className="mt-1 flex justify-between gap-2 text-xs text-muted"><span className="truncate">{isCustomer ? o.operatorName || "در انتظار اپراتور" : o.customerName || "مشتری"}</span><span className="shrink-0">{ORDER_STATUS_FA[o.status] ?? o.status}</span></span>
          <span className="mt-1 block text-[10px] text-muted">{faDate(o.updatedAt ?? o.createdAt)}</span>
        </Link>)}
        {visible.length === 0 && <p className="p-4 text-sm text-muted">گفتگویی ندارید.</p>}
      </div>
    </div>
  </aside>;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const presence = usePresence((s) => s.online);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [customerRatingOpen, setCustomerRatingOpen] = useState(false);
  const load = useCallback(() => {
    setError("");
    api
      .get<Order>(`/api/orders/${id}`)
      .then(setOrder)
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
    // پاپ‌آپ امتیاز می‌تواند از دکمه داخل چت هم باز شود
    const openRating = () => setRatingOpen(true);
    window.addEventListener("afagh:open-rating", openRating);
    const socket = getSocket();
    const onStatus = (d: { orderId: number }) => {
      if (String(d.orderId) === id) load();
    };
    socket?.on("order:status", onStatus);
    socket?.on("order:accepted", onStatus);
    socket?.on("order:invoiced", onStatus);
    socket?.on("order:paid", onStatus);
    socket?.on("order:delivered", onStatus);
    socket?.on("user:rated", onStatus);
    const onWallet = () => load();
    window.addEventListener("afagh:wallet:changed", onWallet);
    return () => {
      socket?.off("order:status", onStatus);
      socket?.off("order:accepted", onStatus);
      socket?.off("order:invoiced", onStatus);
      socket?.off("order:paid", onStatus);
      socket?.off("order:delivered", onStatus);
      window.removeEventListener("afagh:wallet:changed", onWallet);
      window.removeEventListener("afagh:open-rating", openRating);
    };
  }, [id, load]);

  if (error && !order) return <ErrorState message={error} onRetry={load} />;
  if (!order) return <Spinner />;

  const isCustomer = user?.id === order.customerId;
  const isOperator = user?.id === order.operatorId;
  const isStaff = user?.role === "admin" || user?.role === "support";

  // ریویو مدارک ضمیمه‌شده فقط در اختیار اپراتور همین سفارش است
  const canReviewDocs =
    isOperator ||
    (user?.role === "institute_manager" &&
      !!user.instituteId &&
      user.instituteId === order.instituteId);

  const COMPLAINT_STATUSES = [
    "accepted",
    "invoiced",
    "paid",
    "in_progress",
    "delivered",
    "completed",
  ];
  const canComplain =
    !isStaff &&
    COMPLAINT_STATUSES.includes(order.status) &&
    (isCustomer || isOperator || user?.role === "institute_manager");

  // دکمه انصراف داخل چت: مشتری تا پیش از تحویل، اپراتور تا پیش از پرداخت
  const canCancel =
    (isCustomer &&
      !["delivered", "completed", "cancelled", "disputed"].includes(
        order.status,
      )) ||
    (isOperator && ["accepted", "invoiced"].includes(order.status));

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const counterpartName = isCustomer ? order.operatorName : order.customerName;
  const counterpartId = isCustomer ? order.operatorId : order.customerId;
  const counterpartOnline = isOnline(presence, counterpartId)
    ? true
    : isCustomer
      ? !!order.operatorOnline
      : !!order.customerOnline;

  const cancel = () => {
    if (!confirm("از این سفارش انصراف می‌دهید؟")) return;
    act(() => api.post(`/api/orders/${order.id}/cancel`));
  };
  const withdraw = () => {
    if (!confirm("از این کار انصراف می‌دهید؟ سفارش به صف اپراتورها برمی‌گردد."))
      return;
    act(() => api.post(`/api/orders/${order.id}/withdraw`));
  };
  const deliver = () =>
    act(() => api.post(`/api/orders/${order.id}/deliver`, {}));

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <ConversationList activeId={String(order.id)} isCustomer={isCustomer} />
      <div className="min-w-0 space-y-4">
      <Link href={isCustomer ? "/app" : "/operator/jobs"} className="btn-ghost w-full lg:hidden">
        <Icon name="chat" size={16} /> بازگشت به فهرست گفتگوها
      </Link>
      <div className="border-b border-line pb-5">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h1 className="page-title ">
              {order.title || `سفارش #${order.id}`}
            </h1>
            <p className="mt-1 text-xs text-muted">
              {order.serviceTypeName && <>{order.serviceTypeName} · </>}
              {faDate(order.createdAt)}
            </p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="text-muted">وضعیت:</span>
          <span className="font-bold">
            {ORDER_STATUS_FA[order.status] ?? order.status}
          </span>
          {order.status === "accepted" && (
            <span className="text-xs text-muted">— منتظر فاکتور اپراتور</span>
          )}
          {order.status === "invoiced" && (
            <span className="text-xs text-muted">— منتظر پرداخت شما</span>
          )}
          {order.status === "paid" && (
            <span className="text-xs text-muted">— کار در جریان است</span>
          )}
          {order.status === "delivered" && (
            <span className="text-xs text-muted">— تحویل را تایید کنید</span>
          )}
        </div>

        {counterpartName && (
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span
              className={`h-2.5 w-2.5 rounded-full ${counterpartOnline ? "bg-success" : "bg-muted/40"}`}
              title={counterpartOnline ? "آنلاین" : "آفلاین"}
            />
            <span className="font-bold">{counterpartName}</span>
            <span className="text-xs text-muted">
              ({counterpartOnline ? "آنلاین" : "آفلاین"})
              {isCustomer && " — اپراتور"}
            </span>
          </div>
        )}

        {(order.description || order.attachmentUrl || order.location) && (
          <details className="mt-3 rounded-xl border border-line bg-panel2/40 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-muted">
              جزئیات و فایل‌های سفارش
            </summary>
            {order.description && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
                {order.description}
              </p>
            )}
            {order.attachmentUrl && (
              <a
                href={fileUrl(order.attachmentUrl) ?? "#"}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex text-sm text-accent underline"
              >
                فایل پیوست درخواست
              </a>
            )}
            {order.location && (
              <p className="mt-2 text-xs text-muted">{order.location}</p>
            )}
          </details>
        )}
      </div>

      {error && <Alert>{error}</Alert>}

      {/* چت — همه چیز اینجا هست: پیام‌ها، فاکتور، پرداخت، نظر و دکمه‌های اقدام */}
      <ChatBox
        orderId={order.id}
        name={counterpartName ?? "گفتگو"}
        online={counterpartOnline}
        canReview={canReviewDocs}
        isCustomer={isCustomer}
        lockedByComplaint={order.status === "disputed"}
        readOnly={["disputed", "delivered", "completed"].includes(order.status)}
        closedMessage={
          order.status === "disputed"
            ? "به‌دلیل ثبت شکایت، گفتگو فقط برای مشاهده و دریافت فایل‌ها در دسترس است."
            : "پس از تحویل کار، گفتگو فقط برای مشاهده و دریافت فایل‌ها در دسترس است."
        }
        invoiceEditing={order.status === "invoiced"}
        onComplaint={
          canComplain && order.status !== "disputed"
            ? () => setComplaintOpen(true)
            : undefined
        }
        onInvoice={
          // فاکتور اول پس از پذیرش؛ فاکتورهای بعدی پس از پرداخت قبلی
          isOperator &&
          ["accepted", "invoiced", "paid", "in_progress"].includes(order.status)
            ? () => setInvoiceOpen(true)
            : undefined
        }
        onDeliver={
          isOperator && ["paid", "in_progress"].includes(order.status)
            ? deliver
            : undefined
        }
        onRate={
          isCustomer && order.status === "delivered"
            ? () => setRatingOpen(true)
            : undefined
        }
        onRateCustomer={
          isOperator &&
          order.status === "completed" &&
          order.customerRating == null
            ? () => setCustomerRatingOpen(true)
            : undefined
        }
        onCancel={canCancel ? (isOperator ? withdraw : cancel) : undefined}
      />

      {/* امتیازی که اپراتور قبلاً به مشتری داده */}
      {order.customerRating != null && (
        <Alert tone="success">
          امتیاز شما به این مشتری:{" "}
          <b>{order.customerRating.toFixed(1)}</b>
          {order.customerRatingComment
            ? ` — ${order.customerRatingComment}`
            : ""}
        </Alert>
      )}

      {/* هشدار شکایت در جریان */}
      {order.status === "disputed" && (
        <Alert tone="warn">
          شکایت ثبت شده و در جریان داوری پشتیبانی است. تا اعلام رأی صبر کنید.
        </Alert>
      )}

      {/* پاپ‌آپ ثبت شکایت */}
      <ComplaintDialog
        open={complaintOpen}
        orderId={order.id}
        onClose={() => setComplaintOpen(false)}
        onDone={() => {
          setComplaintOpen(false);
          load();
        }}
      />

      {/* پاپ‌آپ صدور فاکتور */}
      <InvoiceDialog
        open={invoiceOpen}
        orderId={order.id}
        onClose={() => setInvoiceOpen(false)}
        onIssued={load}
      />

      {/* پاپ‌آپ تایید کار و امتیاز */}
      <RatingDialog
        open={ratingOpen}
        orderId={order.id}
        onClose={() => setRatingOpen(false)}
        onDone={() => {
          setRatingOpen(false);
          load();
          // موجودی/وضعیت کیف پول هم به‌روز شود
          window.dispatchEvent(new CustomEvent("afagh:wallet:changed"));
        }}
      />

      {/* پاپ‌آپ امتیاز اپراتور به مشتری */}
      <CustomerRatingDialog
        open={customerRatingOpen}
        orderId={order.id}
        customerName={order.customerName}
        onClose={() => setCustomerRatingOpen(false)}
        onDone={() => {
          setCustomerRatingOpen(false);
          load();
        }}
      />
      </div>
    </div>
  );
}
