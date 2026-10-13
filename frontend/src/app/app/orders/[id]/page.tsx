"use client";

import { useParams, useRouter } from "next/navigation";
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
  const router = useRouter();

  /** مسیر صفحه شکایات متناسب با نقش کاربر. */
  const complaintsHrefFor = (role?: string) =>
    role === "operator"
      ? "/operator/complaints"
      : role === "institute_manager"
        ? "/institute/complaints"
        : "/app/complaints";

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

  // با ثبت شکایت، گفتگو بسته می‌شود و کاربر به صفحه پرونده هدایت می‌شود
  const disputed = order?.status === "disputed";
  useEffect(() => {
    if (disputed) router.replace(complaintsHrefFor(user?.role));
  }, [disputed, user?.role, router]);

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
    <div className="space-y-4">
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

        {order.description && (
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7">
            {order.description}
          </p>
        )}

        {order.attachmentUrl && (
          <a
            href={fileUrl(order.attachmentUrl) ?? "#"}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex text-sm text-accent underline"
          >
            فایل پیوست درخواست
          </a>
        )}
        {order.location && (
          <p className="mt-2 text-xs text-muted">{order.location}</p>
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
        invoiceEditing={order.status === "invoiced"}
        onComplaint={
          canComplain && order.status !== "disputed"
            ? () => setComplaintOpen(true)
            : undefined
        }
        onInvoice={
          // صدور در وضعیت «پذیرفته‌شده»؛ ویرایش تا پیش از پرداخت
          isOperator &&
          (order.status === "accepted" || order.status === "invoiced")
            ? () => setInvoiceOpen(true)
            : undefined
        }
        onDeliver={
          isOperator && order.status === "paid" ? deliver : undefined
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
  );
}
