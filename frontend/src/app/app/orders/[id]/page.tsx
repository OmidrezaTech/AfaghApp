"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import ChatBox from "@/components/ChatBox";
import { Alert, Spinner, StatusBadge, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import { usePresence, isOnline } from "@/lib/presence";
import { ORDER_STATUS_FA, faDate, money, type Order } from "@/lib/types";

interface InvoiceItem {
  id: number;
  serviceItemId: number | null;
  title: string;
  quantity: number;
  unitPrice: number;
  total: number;
  note?: string | null;
}

interface Invoice {
  id: number;
  amount: number;
  commission: number;
  operatorAmount: number;
  note: string;
  status: string;
  items: InvoiceItem[];
}

interface OrderDetail extends Order {
  invoice?: Invoice | null;
}

interface ServiceItem {
  id: number;
  name: string;
  basePrice: number;
}

interface ServiceType {
  id: number;
  name: string;
  items: ServiceItem[];
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const presence = usePresence((s) => s.online);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5);

  const load = useCallback(() => {
    setError("");
    api
      .get<OrderDetail>(`/api/orders/${id}`)
      .then(setOrder)
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
    const socket = getSocket();
    const onStatus = (d: { orderId: number; status: string }) => {
      if (String(d.orderId) === id) load();
    };
    socket?.on("order:status", onStatus);
    socket?.on("order:accepted", onStatus);
    socket?.on("order:invoiced", onStatus);
    socket?.on("order:paid", onStatus);
    socket?.on("order:delivered", onStatus);
    // شارژ تاییدشده → موجودی/وضعیت سفارش بدون لود تازه شود
    const onWallet = () => load();
    window.addEventListener("afagh:wallet:changed", onWallet);
    return () => {
      socket?.off("order:status", onStatus);
      socket?.off("order:accepted", onStatus);
      socket?.off("order:invoiced", onStatus);
      socket?.off("order:paid", onStatus);
      socket?.off("order:delivered", onStatus);
      window.removeEventListener("afagh:wallet:changed", onWallet);
    };
  }, [id, load]);

  if (error && !order) return <ErrorState message={error} onRetry={load} />;
  if (!order) return <Spinner />;

  const isCustomer = user?.id === order.customerId;
  const isOperator = user?.id === order.operatorId;
  const isStaff = user?.role === "admin" || user?.role === "support";

  // شکایت فقط مخصوص مشتری نیست: هر دو طرف سفارش و مدیر موسسه هم می‌توانند شکایت ثبت کنند.
  // پرونده وقتی باز می‌شود که کار وارد مرحله تعامل شده باشد (نه قبل از پذیرش/فاکتور).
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

  const uploadReceipt = (file: File) =>
    act(async () => {
      const form = new FormData();
      form.append("file", file);
      await api.postForm(`/api/payments/orders/${order.id}/receipt`, form);
    });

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

        {/* وضعیت ساده - فقط اعلام وضعیت */}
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

        {/* نام و وضعیت آنلاین طرف مقابل (مثل پیام‌رسان) */}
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

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <aside
          className="min-w-0 space-y-4 xl:order-2"
          aria-label="فاکتور و اقدامات سفارش"
        >
          {/* فاکتور صادرشده - نمایش آیتم‌ها + جمع کل */}
          {order.invoice && (
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Icon name="clip" size={15} className="text-accent" />
                  فاکتور
                </h2>
                <span className="text-xs text-muted">#{order.invoice.id}</span>
              </div>
              <div className="divide-y divide-line">
                {order.invoice.items.map((it) => (
                  <div key={it.id} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{it.title}</span>
                      <div className="text-left">
                        <div>{money(it.total)}</div>
                      </div>
                    </div>
                    {it.note && (
                      <p className="mt-1 text-xs leading-5 text-muted">
                        ↳ {it.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {order.invoice.note && (
                <p className="mt-2 text-xs text-muted">{order.invoice.note}</p>
              )}
              <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted">جمع کل</span>
                  <span className="font-semibold">
                    {money(order.invoice.amount)}
                  </span>
                </div>
                {isOperator && (
                  <>
                    <div className="flex justify-between text-xs text-danger">
                      <span>کمیسیون پلتفرم</span>
                      <span>−{money(order.invoice.commission)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-success">
                      <span>سهم شما</span>
                      <span>{money(order.invoice.operatorAmount)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* صدور فاکتور توسط اپراتور - فقط یک‌بار تا زمان صدور؛ پس از آن فقط نمایش */}
          {isOperator && order.status === "accepted" && (
            <InvoiceBuilder
              orderId={order.id}
              onIssued={() => {
                load();
              }}
            />
          )}
          {isOperator && order.status === "invoiced" && (
            <Alert tone="success">
              فاکتور صادر شده و منتظر پرداخت مشتری است. امکان صدور فاکتور مجدد
              وجود ندارد.
            </Alert>
          )}

          {/* پرداخت: مرحله invoiced */}
          {isCustomer && order.status === "invoiced" && (
            <WalletPayment
              orderId={order.id}
              amount={order.amount}
              onPaid={() => act(() => Promise.resolve())}
              reload={load}
            />
          )}

          {isCustomer && order.status === "paid" && (
            <Alert tone="success">
              پرداخت شما تایید شد و اپراتور در حال انجام کار است.
            </Alert>
          )}

          {/* دکمه تحویل اپراتور */}
          {isOperator && order.status === "paid" && (
            <button
              className="btn-primary w-full"
              disabled={busy}
              onClick={() =>
                act(() => api.post(`/api/orders/${order.id}/deliver`, {}))
              }
            >
              <Icon name="archive" size={16} />
              تحویل کار به مشتری
            </button>
          )}

          {/* بررسی تحویل توسط مشتری */}
          {isCustomer && order.status === "delivered" && (
            <div className="card space-y-3 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Icon name="check" size={16} className="text-success" />
                تایید دریافت کار
              </h2>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={`${v.toLocaleString("fa-IR")} ستاره`}
                    aria-pressed={v === rating}
                    onClick={() => setRating(v)}
                    className="flex h-10 w-10 items-center justify-center rounded-md text-2xl hover:bg-panel2"
                  >
                    <span className={v <= rating ? "text-warn" : "text-line"}>
                      ★
                    </span>
                  </button>
                ))}
              </div>
              <button
                className="btn-primary w-full"
                disabled={busy}
                onClick={() =>
                  act(() =>
                    api.post(`/api/orders/${order.id}/complete`, { rating }),
                  )
                }
              >
                تایید دریافت و آزادسازی پول
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {/* ثبت شکایت — برای هر دو طرف سفارش (مشتری، اپراتور و مدیر موسسه) */}
            {canComplain && order.status !== "disputed" && (
              <button
                className="btn-ghost btn-sm text-danger"
                disabled={busy}
                onClick={() => {
                  const reason = prompt(
                    "دلیل شکایت را کامل بنویسید (حداقل ۱۰ کاراکتر).\nطرف مقابل می‌تواند دفاعیه بنویسد و سپس تیم داوری رسیدگی می‌کند.",
                  );
                  if (reason && reason.trim().length >= 10) {
                    act(() =>
                      api.post(`/api/orders/${order.id}/complaint`, {
                        reason: reason.trim(),
                      }),
                    );
                  }
                }}
              >
                <Icon name="badge" size={15} />
                ثبت شکایت
              </button>
            )}

            {order.status === "disputed" && (
              <Alert tone="warn">
                شکایت ثبت شده و در جریان داوری پشتیبانی است. تا اعلام رأی صبر
                کنید.
              </Alert>
            )}

            {/* انصراف: مشتری */}
            {isCustomer &&
              !["delivered", "completed", "cancelled", "disputed"].includes(
                order.status,
              ) && (
                <button
                  className="btn-ghost btn-sm text-danger"
                  disabled={busy}
                  onClick={cancel}
                >
                  <Icon name="x" size={16} /> انصراف از سفارش
                </button>
              )}

            {/* انصراف: اپراتور (فقط قبل از پرداخت مشتری) */}
            {isOperator && ["accepted", "invoiced"].includes(order.status) && (
              <button
                className="btn-ghost btn-sm text-danger"
                disabled={busy}
                onClick={withdraw}
              >
                <Icon name="x" size={16} /> انصراف از کار
              </button>
            )}
          </div>
        </aside>
        <div className="min-w-0 xl:order-1">
          <ChatBox
            orderId={order.id}
            name={counterpartName ?? "گفتگو"}
            online={counterpartOnline}
          />
        </div>
      </div>
    </div>
  );
}

/** پرداخت سفارش: اول از کیف پول، بعد کارت‌به‌کارت با رسید */
function WalletPayment({
  orderId,
  amount,
  reload,
}: {
  orderId: number;
  amount: number;
  onPaid: () => void;
  reload: () => void;
}) {
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCard, setShowCard] = useState(false);

  const loadBalance = () =>
    api
      .get<{ balance: number }>("/api/wallet")
      .then((w) => setBalance(w.balance))
      .catch((e) => {
        setError(e.message);
        setBalance(null);
      });

  useEffect(() => {
    loadBalance();
  }, []);

  const payFromWallet = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/pay-from-wallet`);
      reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadReceipt = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      await api.postForm(`/api/payments/orders/${orderId}/receipt`, form);
      reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const enough = balance !== null && balance >= amount;

  return (
    <div className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <Icon name="card" size={16} />
        پرداخت فاکتور — {money(amount)}
      </h2>
      {error && <Alert>{error}</Alert>}

      {/* کیف پول */}
      <div
        className={`rounded-xl border p-4 ${enough ? "border-success/40 bg-success/5" : "border-line bg-panel2/40"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-1.5 font-bold">
            <Icon name="wallet" size={15} className="text-success" />
            پرداخت از کیف پول
          </span>
          <span className={enough ? "text-success" : "text-warn"}>
            موجودی: {balance === null ? "..." : money(balance)}
          </span>
        </div>
        <button
          className={`mt-3 w-full ${enough ? "btn-primary" : "btn-ghost"}`}
          disabled={busy || balance === null}
          onClick={
            enough
              ? payFromWallet
              : () => (window.location.href = "/app/wallet")
          }
        >
          {enough ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="check" size={15} /> پرداخت فوری از کیف پول
            </span>
          ) : (
            "شارژ کیف پول"
          )}
        </button>
        {!enough && balance !== null && (
          <p className="mt-2 text-xs text-muted">
            موجودی کافی نیست — {money(amount - balance)} کم دارید. با شارژ کیف
            پول، پرداخت فوری انجام می‌شود.
          </p>
        )}
      </div>

      {/* کارت‌به‌کارت (بزرگ‌تر فاکتورها) */}
      <div className="rounded-xl border border-line p-4">
        <button
          className="flex w-full items-center justify-between text-sm"
          onClick={() => setShowCard(!showCard)}
        >
          <span className="flex items-center gap-1.5 font-bold">
            <Icon name="card" size={15} />
            پرداخت کارت‌به‌کارت + رسید
          </span>
          <span className="text-muted">{showCard ? "−" : "+"}</span>
        </button>
        {showCard && (
          <div className="mt-3 space-y-3">
            <div className="rounded-lg border border-brand/40 bg-accent/5 p-3 text-sm">
              <div className="mb-1 text-xs text-muted">
                واریز کنید به کارت ادمین:
              </div>
              <CardNumber />
            </div>
            <p className="text-xs leading-5 text-muted">
              پس از واریز، تصویر رسید را آپلود کنید. ادمین رسید را بررسی می‌کند
              و بعد از تایید، مبلغ به کیف پول شما نشسته و سفارش پرداخت‌شده
              می‌شود.
            </p>
            <label className="btn-ghost w-full cursor-pointer">
              <Icon name="upload" size={16} /> آپلود رسید واریز
              <input
                type="file"
                accept="image/*,.pdf"
                className="sr-only"
                onChange={(e) =>
                  e.target.files?.[0] && uploadReceipt(e.target.files[0])
                }
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

function CardNumber() {
  const [card, setCard] = useState("...");
  const [holder, setHolder] = useState("");
  useEffect(() => {
    api
      .get<Record<string, { value: string }>>("/api/settings")
      .then((s) => {
        setCard(s.admin_card_number?.value || "تنظیم نشده");
        setHolder(s.admin_card_holder?.value || "آفاق‌اپ");
      })
      .catch(() => {});
  }, []);
  return (
    <div>
      <div className="font-semibold tracking-wider" dir="ltr">
        {card}
      </div>
      <div className="mt-1 text-xs text-muted">به نام: {holder}</div>
    </div>
  );
}

function InvoiceBuilder({
  orderId,
  onIssued,
}: {
  orderId: number;
  onIssued: () => void;
}) {
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  // انتخاب زیرخدمت‌ها: فقط از نرخنامه + توضیح اپراتور برای هرکدام
  const [picked, setPicked] = useState<
    { serviceItemId: number; note: string }[]
  >([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then(setTypes)
      .catch((e) => {
        setError(e.message);
        setTypes([]);
      });
  }, []);

  const allItems = (types ?? []).flatMap((t) =>
    t.items.map((i) => ({ ...i, typeName: t.name })),
  );

  const toggle = (si: { id: number }) => {
    setPicked((prev) =>
      prev.some((p) => p.serviceItemId === si.id)
        ? prev.filter((p) => p.serviceItemId !== si.id)
        : [...prev, { serviceItemId: si.id, note: "" }],
    );
  };

  const total = picked.reduce((s, p) => {
    const found = allItems.find((a) => a.id === p.serviceItemId);
    return s + (found?.basePrice ?? 0);
  }, 0);

  const submit = async () => {
    setError("");
    if (picked.length === 0) return setError("حداقل یک زیرخدمت انتخاب کنید");
    setBusy(true);
    try {
      await api.post(`/api/orders/${orderId}/invoice`, {
        items: picked.map((p) => ({
          serviceItemId: p.serviceItemId,
          note: p.note,
        })),
        note,
      });
      onIssued();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <Icon name="clip" size={15} className="text-accent" />
        صدور فاکتور — انتخاب زیرخدمت از نرخنامه
      </h2>
      <p className="text-xs text-muted">
        قیمت هر زیرخدمت از نرخنامه محاسبه می‌شود؛ برای هرکدام توضیح بنویسید.
      </p>

      {/* لیست زیرخدمت‌ها بر اساس حوزه */}
      <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border border-line p-3">
        {(types ?? []).map((t) => (
          <div key={t.id}>
            <div className="mb-1 text-[11px] font-bold text-muted">
              {t.name}
            </div>
            <div className="flex flex-wrap gap-2">
              {t.items.map((si) => {
                const active = picked.some((p) => p.serviceItemId === si.id);
                return (
                  <button
                    key={si.id}
                    type="button"
                    onClick={() => toggle(si)}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? "border-brand bg-accent/15 font-bold text-accent"
                        : "border-line text-muted hover:border-muted"
                    }`}
                  >
                    {si.name} · {money(si.basePrice)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {(types ?? []).length === 0 && (
          <p className="text-xs text-muted">زیرخدمتی ثبت نشده</p>
        )}
      </div>

      {/* توضیح هر زیرخدمت انتخابی */}
      {picked.map((p) => {
        const found = allItems.find((a) => a.id === p.serviceItemId);
        return (
          <div
            key={p.serviceItemId}
            className="rounded-xl border border-brand/40 bg-accent/5 p-3"
          >
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-bold">{found?.name}</span>
              <span className="text-warn">{money(found?.basePrice ?? 0)}</span>
            </div>
            <input
              aria-label="توضیحات ردیف صورتحساب"
              className="input"
              placeholder="توضیح این زیرخدمت (مثلاً مشخصات خودرو/شرکت...)"
              value={p.note}
              onChange={(e) =>
                setPicked((prev) =>
                  prev.map((x) =>
                    x.serviceItemId === p.serviceItemId
                      ? { ...x, note: e.target.value }
                      : x,
                  ),
                )
              }
            />
          </div>
        );
      })}

      <input
        aria-label="توضیحات صورتحساب"
        className="input"
        placeholder="یادداشت فاکتور (اختیاری)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted">جمع کل</span>
        <span className="font-semibold">{money(total)}</span>
      </div>

      {error && <Alert>{error}</Alert>}
      <button className="btn-primary w-full" disabled={busy} onClick={submit}>
        صدور فاکتور
      </button>
    </div>
  );
}
