"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { faDate, money, REVIEW_FA, type ChatMessage } from "@/lib/types";
import Icon, { type IconName } from "@/components/Icon";
import VaultPicker from "@/components/VaultPicker";
import { Alert, Spinner } from "@/components/ui";

export default function ChatBox({
  orderId,
  name,
  online = false,
  conversationTitle,
  orderStatus,
  onConversationInfoClick,
  backHref,
  /** فقط اپراتورِ همین سفارش اجازه ریویو مدارک ضمیمه‌شده را دارد */
  canReview = false,
  /** دکمه‌های هدر چت */
  onComplaint,
  onInvoice,
  onDeliver,
  onRate,
  /** امتیاز اپراتور به مشتری (پس از پایان سفارش) */
  onRateCustomer,
  /** دکمه «انصراف از کار» در نوار سنجاق */
  onCancel,
  /** مشتری است (برای نمایش دکمه پرداخت و فرم تایید کار) */
  isCustomer = false,
  /** پرونده شکایت باز است؛ تاریخچه فقط‌خواندنی می‌ماند */
  lockedByComplaint = false,
  /** سفارش تحویل/تکمیل شده؛ تاریخچه و فایل‌ها قابل مشاهده‌اند اما پیام بسته است */
  readOnly = false,
  closedMessage = "این گفتگو فقط برای مشاهده و دریافت فایل‌ها در دسترس است.",
  /** شناسه شکایت، برای لینک مستقیم به صفحه پرونده */
  complaintId,
  /** فاکتور از قبل صادر شده → دکمه به «ویرایش» تغییر می‌کند */
  invoiceEditing = false,
}: {
  orderId: number;
  name?: string;
  online?: boolean;
  conversationTitle?: string;
  orderStatus?: string;
  onConversationInfoClick?: () => void;
  backHref?: string;
  canReview?: boolean;
  onComplaint?: () => void;
  onInvoice?: () => void;
  onDeliver?: () => void;
  onRate?: () => void;
  onRateCustomer?: () => void;
  onCancel?: () => void;
  isCustomer?: boolean;
  lockedByComplaint?: boolean;
  readOnly?: boolean;
  closedMessage?: string;
  complaintId?: number | null;
  invoiceEditing?: boolean;
}) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [vaultOpen, setVaultOpen] = useState(false);
  const [reviewing, setReviewing] = useState(0);
  const [paying, setPaying] = useState(false);
  /** سهم اپراتور پس از کمیسیون — مشتری هرگز این را دریافت نمی‌کند */
  const [share, setShare] = useState<number | null>(null);
  const [shareInvoiceId, setShareInvoiceId] = useState<number | null>(null);

  // این endpoint برای مشتری سهم را برنمی‌گرداند، پس نمایش‌اش امن است
  useEffect(() => {
    if (!canReview) {
      setShare(null);
      setShareInvoiceId(null);
      return;
    }
    let alive = true;
    const refreshShare = () => {
      api
        .get<{ id?: number; operatorAmount?: number }>(`/api/orders/${orderId}/invoice`)
        .then((inv) => {
          if (!alive) return;
          setShare(inv?.operatorAmount ?? null);
          setShareInvoiceId(inv?.id ?? null);
        })
        .catch(() => {
          if (!alive) return;
          setShare(null);
          setShareInvoiceId(null);
        });
    };
    const onInvoiceChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ orderId?: number }>).detail;
      if (detail?.orderId === orderId) refreshShare();
    };
    refreshShare();
    window.addEventListener("afagh:invoice:changed", onInvoiceChanged);
    return () => {
      alive = false;
      window.removeEventListener("afagh:invoice:changed", onInvoiceChanged);
    };
  }, [orderId, canReview]);

  const push = (list: ChatMessage[]) =>
    setMessages((prev) => {
      const known = new Set(prev.map((m) => m.id));
      return [...prev, ...list.filter((m) => !known.has(m.id))];
    });

  /** جایگزینی پیام موجود (برای به‌روزرسانی وضعیت ریویو) */
  const replace = (msg: ChatMessage) =>
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));

  useEffect(() => {
    setLoading(true);
    const loadMessages = () => {
      setError("");
      api
        .get<ChatMessage[]>(`/api/orders/${orderId}/chat`)
        .then(setMessages)
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
    };
    loadMessages();

    const socket = getSocket();
    socket?.emit("join_order", { orderId });
    const onAccepted = (event: Event) => {
      const detail = (event as CustomEvent<{ orderId?: number }>).detail;
      if (detail?.orderId === orderId) loadMessages();
    };
    const onNew = (data: { orderId: number; message: ChatMessage }) => {
      if (data.orderId === orderId) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message],
        );
      }
    };
    // نتیجه ریویو مدرک توسط اپراتور → همان پیام به‌روز می‌شود
    const onReview = (data: { orderId: number; message: ChatMessage }) => {
      if (data.orderId === orderId) replace(data.message);
    };
    socket?.on("message:new", onNew);
    socket?.on("message:review", onReview);
    window.addEventListener("afagh:order:accepted", onAccepted);
    return () => {
      socket?.off("message:new", onNew);
      socket?.off("message:review", onReview);
      window.removeEventListener("afagh:order:accepted", onAccepted);
    };
  }, [orderId]);

  /**
   * اسکرول به پایین چت.
   * روی یک ref واقعی (نه parentElement حدس‌زده) و بعد از رندر شدن پیام‌ها؛
   * تصاویر و کارت‌های مالی هم بعد از لود ارتفاع اضافه می‌کنند که با
   * MutationObserver دیده می‌شود.
   */
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const scrollToBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior:
        smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "auto",
    });
  };

  /**
   * بعد از رندر پیام‌ها اسکرول می‌کنیم.
   * یک فریم صبر می‌کنیم تا مرورگر ارتفاع واقعی محتوا را حساب کند؛ وگرنه
   * scrollHeight هنوز صفر است و اسکرول انجام نمی‌شود.
   */
  const scrollAfterRender = (smooth: boolean) => {
    requestAnimationFrame(() => {
      scrollToBottom(smooth);
      // یک فریم دیگر برای محتوایی که در همان چرخه قد می‌کشد (تصویر، فونت)
      requestAnimationFrame(() => scrollToBottom(smooth));
    });
  };

  useEffect(() => {
    if (loading) return;
    // در شروع گفتگو بدون انیمیشن، بعداً نرم
    scrollAfterRender(messages.length <= 3);
  }, [messages.length, loading]);

  // اگر کاربر خودش بالا رفته باشد، پیام جدید او را به پایین نکشد
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  // تغییر ارتفاع محتوا (تصویر/کارت مالی که دیرتر رندر می‌شود)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      if (stickToBottom.current) scrollToBottom(false);
    });
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // پس از پایان لود، دوباره مطمئن می‌شویم که آخرین پیام دیده می‌شود
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => scrollToBottom(false), 120);
    return () => clearTimeout(t);
  }, [loading]);

  /** ارسال پیام متنی */
  const send = async () => {
    if (sending || !text.trim()) return;
    setSending(true);
    setError("");
    try {
      const form = new FormData();
      form.append("body", text);
      const msg = await api.postForm<ChatMessage>(
        `/api/orders/${orderId}/chat`,
        form,
      );
      push([msg]);
      setText("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  /** انتخاب فایل = ارسال فوری پیوست */
  const sendFileImmediately = async (f: File) => {
    setSending(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", f);
      const msg = await api.postForm<ChatMessage>(
        `/api/orders/${orderId}/chat`,
        form,
      );
      push([msg]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const isStaff = user?.role === "admin" || user?.role === "support";
  const invoiceLabel = invoiceEditing ? "ویرایش فاکتور" : "صدور فاکتور";

  /**
   * آیا بعد از این پیام، پیام پرداخت آمده است؟
   * پیام‌ها تغییرناپذیرند، پس وضعیت پرداخت از روی پیام‌های بعدی محاسبه می‌شود.
   */
  const paidAfter = (messageId: number) => {
    const request = messages.find((m) => m.id === messageId);
    const invoiceId = (request?.data as Record<string, any> | null)?.invoiceId;
    return messages.some((m) => {
      if (m.id <= messageId || m.meta !== "payment") return false;
      const paymentInvoiceId = (m.data as Record<string, any> | null)?.invoiceId;
      return invoiceId == null || paymentInvoiceId === invoiceId;
    });
  };

  const cancelledAfter = (messageId: number) => {
    const request = messages.find((m) => m.id === messageId);
    const invoiceId = (request?.data as Record<string, any> | null)?.invoiceId;
    return messages.some((m) => {
      if (m.id <= messageId || m.meta !== "invoice_cancelled") return false;
      const cancelledInvoiceId = (m.data as Record<string, any> | null)?.invoiceId;
      return invoiceId == null || cancelledInvoiceId === invoiceId;
    });
  };

  const supersededAfter = (messageId: number) => {
    const request = messages.find((m) => m.id === messageId);
    const invoiceId = (request?.data as Record<string, any> | null)?.invoiceId;
    return messages.some((m) => {
      if (m.id <= messageId || m.meta !== "invoice") return false;
      const revised = (m.data as Record<string, any> | null) ?? {};
      return revised.edited === true && revised.invoiceId === invoiceId;
    });
  };

  /** آیا سفارش بعد از این پیام تکمیل (تایید مشتری) شده است؟ */
  const completedAfter = (messageId: number) =>
    messages.some((m) => m.id > messageId && m.meta === "release");

  /** پاپ‌آپ امتیاز هم از روی دکمه داخل چت باز می‌شود */
  useEffect(() => {
    const open = () =>
      window.dispatchEvent(new CustomEvent("afagh:open-rating"));
    window.addEventListener("afagh:rate", open);
    return () => window.removeEventListener("afagh:rate", open);
  }, []);

  /** پرداخت فاکتور از کیف پول — از داخل چت */
  const payFromWallet = async () => {
    setPaying(true);
    setError("");
    try {
      await api.post(`/api/orders/${orderId}/pay-from-wallet`);
      window.dispatchEvent(
        new CustomEvent("afagh:wallet:changed", { detail: { orderId } }),
      );
    } catch (e: any) {
      // موجودی ناکافی: کاربر را به صفحه شارژ کیف پول می‌بریم
      if (String(e.message).includes("موجودی")) {
        window.location.href = "/app/wallet";
        return;
      }
      setError(e.message);
    } finally {
      setPaying(false);
    }
  };

  /** تایید/رد مدرک ضمیمه‌شده توسط اپراتور */
  const reviewDoc = async (messageId: number, approve: boolean) => {
    let note = "";
    if (!approve) {
      // انصراف از پنجره = لغو عملیات، نه رد مدرک
      const answer = window.prompt(
        "دلیل رد مدرک را بنویسید (اختیاری).\nدلیل برای مشتری نمایش داده می‌شود.",
      );
      if (answer === null) return;
      note = answer;
    }
    setReviewing(messageId);
    setError("");
    try {
      const msg = await api.post<ChatMessage>(
        `/api/orders/${orderId}/chat/${messageId}/review`,
        { approve, note },
      );
      replace(msg);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setReviewing(0);
    }
  };

  return (
    <div className="chat-panel messenger-chat">
      <div className="messenger-chat-header shrink-0 border-b border-line">
        <div className="messenger-chat-topbar">
          {backHref && (
            <Link
              href={backHref}
              className="messenger-back-link"
              aria-label="بازگشت به فهرست گفتگوها"
              title="بازگشت به فهرست گفتگوها"
            >
              <Icon name="back" size={18} />
            </Link>
          )}
          <div className="messenger-contact">
            <span className="messenger-contact-avatar" aria-hidden="true">
              <Icon name="user" size={19} />
              <span className="messenger-presence-dot" data-online={online || undefined} />
            </span>
            <div className="messenger-contact-copy">
              <span className="messenger-contact-name">{name || "گفتگو"}</span>
              <span className="messenger-contact-presence">{online ? "آنلاین" : "آفلاین"}</span>
            </div>
          </div>
          <button
            type="button"
            className="messenger-more-info"
            onClick={onConversationInfoClick}
            aria-label="اطلاعات بیشتر درباره سفارش و مخاطب"
          >
            <Icon name="info" size={17} />
            <span>اطلاعات بیشتر</span>
          </button>
        </div>

        <div className="messenger-chat-subbar">
          <div className="messenger-order-caption">
            <span className="messenger-order-title">{conversationTitle || "گفتگو"}</span>
            {orderStatus && <span className="messenger-status-chip">{orderStatus}</span>}
          </div>
          <div className="messenger-chat-actions">
            <div className="messenger-chat-action-list">
              {/* صدور/ویرایش فاکتور (اپراتور) */}
              {onInvoice && (
                <HeaderAction
                  icon="tag"
                  label={invoiceLabel}
                  short={invoiceEditing ? "ویرایش فاکتور" : "صدور فاکتور"}
                  onClick={onInvoice}
                  tone="accent"
                />
              )}

              {/* تحویل کار به مشتری (اپراتور) */}
              {onDeliver && (
                <HeaderAction
                  icon="upload"
                  label="تحویل"
                  onClick={onDeliver}
                  tone="primary"
                />
              )}

              {/* تایید کار و امتیاز (مشتری) */}
              {onRate && (
                <HeaderAction
                  icon="star"
                  label="تایید کار"
                  onClick={onRate}
                  tone="primary"
                />
              )}

              {/* امتیاز به مشتری (اپراتور، پس از پایان سفارش) */}
              {onRateCustomer && (
                <HeaderAction
                  icon="heart"
                  label="امتیاز به مشتری"
                  onClick={onRateCustomer}
                  tone="warn"
                />
              )}

              {/* ثبت شکایت */}
              {onComplaint && (
                <HeaderAction
                  icon="gavel"
                  label="شکایت"
                  onClick={onComplaint}
                  tone="danger"
                />
              )}
            </div>
            {isStaff && <span className="badge shrink-0 bg-warn/10 text-warn">فقط‌خواندنی</span>}
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="chat-messages"
        role="log"
        aria-label="پیام‌های سفارش"
        aria-live="polite"
      >
        {loading ? (
          <ChatSkeleton />
        ) : (
          !messages.length && (
            <div className="messenger-chat-empty">
              <span className="messenger-chat-empty-icon">
                <Icon name="chat" size={22} />
              </span>
              <strong>هنوز پیامی در این گفتگو نیست</strong>
              <span>پیام‌ها و فایل‌های مربوط به این سفارش را همین‌جا ردوبدل کنید.</span>
            </div>
          )
        )}
        {messages.map((m) => {
          const mine = m.senderId === user?.id;

          // پیام‌های مالی (فاکتور/پرداخت/آزادسازی پول) به شکل کارت خوانا
          // وسط چت نمایش داده می‌شوند، نه مثل متن ساده.
          if (m.kind === "system" && m.meta) {
            return (
              <SystemCard
                key={m.id}
                message={m}
                isOperator={canReview}
                isCustomer={isCustomer}
                paid={paidAfter(m.id)}
                cancelled={cancelledAfter(m.id)}
                superseded={supersededAfter(m.id)}
                paying={paying}
                onPay={() => payFromWallet()}
                completed={completedAfter(m.id)}
                share={
                  (m.data as Record<string, any> | null)?.invoiceId === shareInvoiceId
                    ? share
                    : null
                }
              />
            );
          }

          return (
            <div
              key={m.id}
              className={`flex ${mine ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`chat-bubble ${
                  m.kind === "system"
                    ? "rounded-lg bg-panel2/70 text-muted text-xs"
                    : mine
                      ? "rounded-lg rounded-br-sm"
                      : "rounded-lg rounded-bl-sm border border-line bg-panel2"
                } ${m.kind === "system" ? "" : mine ? "border border-line/60" : ""}`}
                style={
                  m.kind === "system"
                    ? undefined
                    : mine
                      ? {
                          background: "var(--bubble-me)",
                          color: "var(--bubble-me-ink)",
                        }
                      : undefined
                }
              >
                {!mine && m.kind !== "system" && (
                  <div className="messenger-message-sender">{name || "طرف گفتگو"}</div>
                )}
                {m.title && (
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-semibold">{m.title}</span>
                    {m.meta && (
                      <span className="badge bg-accent/10 text-accent">
                        <Icon name="archive" size={11} />
                        {m.meta}
                      </span>
                    )}
                  </div>
                )}
                {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                {m.fileUrl && (
                  <a
                    href={fileUrl(m.fileUrl) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 flex items-center gap-1 text-xs underline"
                  >
                    <Icon name="clip" size={16} className="inline" />
                    {m.fileName || "فایل"}
                  </a>
                )}

                {/* ریویو مدرک ضمیمه‌شده از بانک مدارک */}
                {m.reviewStatus && m.reviewStatus !== "none" && (
                  <div className="mt-2 space-y-1.5 border-t border-current/15 pt-2 text-[11px]">
                    <span
                      className={`badge ${
                        m.reviewStatus === "approved"
                          ? "bg-success/15 text-success"
                          : m.reviewStatus === "rejected"
                            ? "bg-danger/15 text-danger"
                            : "bg-warn/15 text-warn"
                      }`}
                    >
                      <Icon
                        name={
                          m.reviewStatus === "approved"
                            ? "check"
                            : m.reviewStatus === "rejected"
                              ? "x"
                              : "clock"
                        }
                        size={11}
                      />
                      مدرک: {REVIEW_FA[m.reviewStatus]}
                    </span>
                    {m.reviewNote && (
                      <p className="leading-5 opacity-80">
                        توضیح اپراتور: {m.reviewNote}
                      </p>
                    )}
                    {/* فقط اپراتور سفارش و فقط وقتی هنوز بررسی نشده */}
                    {canReview && m.reviewStatus === "pending" && (
                      <div className="flex gap-1.5 pt-0.5">
                        <button
                          className="btn-success !px-2.5 !py-1 text-[11px]"
                          disabled={reviewing === m.id}
                          onClick={() => reviewDoc(m.id, true)}
                        >
                          <Icon name="check" size={12} /> تایید مدرک
                        </button>
                        <button
                          className="btn-danger !px-2.5 !py-1 text-[11px]"
                          disabled={reviewing === m.id}
                          onClick={() => reviewDoc(m.id, false)}
                        >
                          <Icon name="x" size={12} /> رد مدرک
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <div className="messenger-message-time">
                  <time dateTime={m.createdAt ?? undefined} title={faDate(m.createdAt)}>
                    {faTime(m.createdAt)}
                  </time>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!isStaff && lockedByComplaint && (
        <div className="space-y-2 border-t border-line bg-danger/5 p-3 text-center">
          <p className="text-xs font-bold text-danger">
            به دلیل ثبت شکایت، گفتگو بسته شده است
          </p>
          <p className="text-[11px] leading-5 text-muted">
            ادامه گفتگو و دفاعیه در صفحه شکایت انجام می‌شود تا مدارک همان سکوت
            ثبت‌شده در پرونده باقی بماند.
          </p>
          <a
            className="btn-danger btn-sm inline-flex items-center gap-1.5"
            href={complaintsHref(user?.role)}
          >
            <Icon name="gavel" size={14} />
            رفتن به صفحه شکایت
          </a>
        </div>
      )}

      {!isStaff && readOnly && !lockedByComplaint && (
        <div className="border-t border-line bg-panel2/50 p-3 text-center text-xs text-muted">
          {closedMessage}
        </div>
      )}

      {!isStaff && !readOnly && !lockedByComplaint && (
        <div className="messenger-composer shrink-0 border-t border-line p-3">
          {error && (
            <div className="mb-3">
              <Alert>{error}</Alert>
            </div>
          )}

          {/* نوار سنجاق: فایل تازه، بانک مدارک و اقدامات سفارش */}
          <div className="messenger-composer-tools mb-2 flex flex-wrap items-center gap-1.5">
            <label
              className="btn-ghost cursor-pointer !px-2.5 !py-1.5"
              title="ارسال فایل تازه"
            >
              <Icon name="clip" size={14} />
              <span className="text-[11px]">فایل تازه</span>
              <input
                type="file"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) sendFileImmediately(f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              className="btn-accent !px-2.5 !py-1.5"
              onClick={() => setVaultOpen(true)}
              title="ارسال اطلاعات و مدارک ذخیره‌شده، بدون آپلود دوباره"
            >
              <Icon name="archive" size={14} />
              <span className="text-[11px]">بانک مدارک</span>
            </button>

            {/* جداکننده — اقدامات مرحله‌ای سفارش */}
            {onCancel && (
              <>
                <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />
                <button
                  className="btn-ghost !px-2.5 !py-1.5 text-danger"
                  onClick={onCancel}
                  title="انصراف از این سفارش"
                >
                  <Icon name="x" size={14} />
                  <span className="text-[11px]">انصراف</span>
                </button>
              </>
            )}
          </div>

          <div className="messenger-composer-input flex items-center gap-2">
            <input
              className="input min-w-0 flex-1"
              aria-label="پیام سفارش"
              placeholder="پیام خود را بنویسید..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            />
            <button
              type="button"
              className="messenger-send-button btn-primary"
              aria-label="ارسال پیام"
              onClick={send}
              disabled={sending || !text.trim()}
            >
              <Icon name="send" size={16} />
              <span>ارسال</span>
            </button>
          </div>
          <p className="messenger-composer-hint">برای ارسال سریع، Enter را بزنید.</p>
          {sending && (
            <div className="mt-2 text-xs text-muted">در حال ارسال...</div>
          )}
        </div>
      )}

      <VaultPicker
        open={vaultOpen}
        orderId={orderId}
        onClose={() => setVaultOpen(false)}
        onSent={(list) => push(list as ChatMessage[])}
      />
    </div>
  );
}

/**
 * اسکلت لود چت.
 * چند حباب خاکستری با ارتفاع تقریبی پیام واقعی می‌سازد تا ظرف پیام‌ها از همان
 * ابتدا ارتفاع درست داشته باشد؛ در نتیجه اسکرول بعد از لود درست کار می‌کند.
 */
function ChatSkeleton() {
  // ارتفاع‌های متفاوت تا حس گفتگوی واقعی بدهد
  const bubbles = [
    { w: "w-2/5", side: "start", h: "h-9" },
    { w: "w-1/2", side: "end", h: "h-12" },
    { w: "w-1/3", side: "start", h: "h-9" },
    { w: "w-3/5", side: "end", h: "h-16" },
  ];
  return (
    <div className="space-y-4" aria-busy="true" aria-label="در حال بارگذاری گفتگو">
      {bubbles.map((b, i) => (
        <div
          key={i}
          className={`flex ${b.side === "start" ? "justify-start" : "justify-end"}`}
        >
          <div
            className={`animate-pulse rounded-lg bg-panel2 ${b.w} ${b.h}`}
            style={{ animationDelay: `${i * 0.12}s` }}
          />
        </div>
      ))}
      <p className="pt-2 text-center text-[11px] text-muted">
        در حال دریافت گفتگو...
      </p>
    </div>
  );
}

function faTime(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

/* ---------------- پیام‌های مالی و نظر داخل چت ---------------- */

/** مسیر صفحه شکایات متناسب با نقش کاربر. */
function complaintsHref(role?: string): string {
  if (role === "operator") return "/operator/complaints";
  if (role === "institute_manager") return "/institute/complaints";
  return "/app/complaints";
}

/**
 * دکمه اقدام هدر چت — آیکون به‌همراه عنوان.
 * عنوان همیشه دیده می‌شود تا کاربر بداند هر دکمه چه کاری می‌کند.
 */
function HeaderAction({
  icon,
  label,
  onClick,
  tone = "ghost",
  short,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  tone?: "primary" | "accent" | "danger" | "warn" | "ghost";
  /** نسخه کوتاه‌تر عنوان، وقتی عنوان کامل باعث شلوغی هدر می‌شود */
  short?: string;
}) {
  const tones: Record<string, string> = {
    primary: "btn-primary",
    accent: "btn-ghost text-accent border-brand/40",
    danger: "btn-ghost text-danger border-danger/40",
    warn: "btn-ghost text-warn border-warn/40",
    ghost: "btn-ghost",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`${tones[tone]} btn-sm inline-flex shrink-0 items-center gap-1 !px-2.5 !py-1.5 text-[11px] font-bold whitespace-nowrap`}
    >
      <Icon name={icon} size={14} className="shrink-0" />
      {short ?? label}
    </button>
  );
}

const META_FA: Record<string, { label: string; icon: IconName; tone: string }> = {
  invoice: { label: "فاکتور", icon: "clip", tone: "text-accent" },
  invoice_cancelled: { label: "فاکتور مرجوع شد", icon: "clip", tone: "text-muted" },
  payment_request: { label: "پرداخت", icon: "wallet", tone: "text-accent" },
  payment: { label: "پرداخت شد", icon: "check", tone: "text-success" },
  release: { label: "پایان کار", icon: "check", tone: "text-success" },
  rating: { label: "نظر", icon: "star", tone: "text-warn" },
  customer_rating: { label: "نظر", icon: "heart", tone: "text-warn" },
  confirm_request: { label: "تایید کار", icon: "check", tone: "text-accent" },
};

/**
 * ستاره‌های امتیاز با انیمیشن ورود پلکانی و ظاهر طلایی.
 * نیم‌امتیاز هم نمایش درست دارد.
 */
function Stars({ value }: { value: number }) {
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  const size = 22;

  return (
    <span className="inline-flex items-center gap-0.5" dir="ltr">
      {[0, 1, 2, 3, 4].map((i) => {
        const isFull = i < full;
        const isHalf = i === full && half;
        return (
          <span
            key={i}
            className="relative inline-block leading-none"
            style={{ width: size, height: size }}
            aria-hidden="true"
          >
            <span
              className="star-item star-empty block"
              style={{ fontSize: size, animationDelay: `${i * 0.1}s` }}
            >
              ★
            </span>
            {(isFull || isHalf) && (
              <span
                className="star-item star-gold star-gold-animated absolute inset-0 block"
                style={{
                  fontSize: size,
                  width: isHalf ? size / 2 : size,
                  overflow: "hidden",
                  animationDelay: `${i * 0.1}s`,
                }}
              >
                ★
              </span>
            )}
          </span>
        );
      })}
      <span className="mr-1.5 text-xs font-bold text-warn" dir="ltr">
        {Number(value).toFixed(1)}
      </span>
    </span>
  );
}


/**
 * کارت رویداد داخل چت: فاکتور، درخواست پرداخت، پرداخت، آزادسازی پول و نظر.
 * دکمه پرداخت همین‌جاست تا کاربر برای پرداخت از چت بیرون نرود.
 */
function SystemCard({
  message,
  isOperator,
  isCustomer,
  paid,
  cancelled,
  superseded,
  paying,
  onPay,
  completed,
  share,
}: {
  message: ChatMessage;
  isOperator: boolean;
  isCustomer: boolean;
  /** آیا سفارش پرداخت شده (پیام پرداخت بعد از این آمده) */
  paid: boolean;
  cancelled: boolean;
  superseded: boolean;
  paying: boolean;
  onPay: () => void;
  /** آیا سفارش بعد از این پیام تکمیل شده است */
  completed: boolean;
  /** سهم اپراتور پس از کمیسیون — فقط برای اپراتور، از endpoint مجاز */
  share: number | null;
}) {
  const meta = META_FA[message.meta ?? ""] ?? {
    label: "اطلاع",
    icon: "info" as IconName,
    tone: "text-muted",
  };
  const data = (message.data ?? {}) as Record<string, any>;

  return (
    <div className="flex justify-center py-1">
      <div className="w-full max-w-[92%] rounded-2xl border border-line bg-panel2/60 p-3.5 shadow-sm sm:max-w-[80%]">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold">
          <span className={meta.tone}>
            <Icon name={meta.icon} size={13} className="inline" /> {meta.label}
          </span>
          <span className="mr-auto font-normal text-muted">
            {faDate(message.createdAt)}
          </span>
        </div>

        {/* فاکتور: اقلام + جمع */}
        {message.meta === "invoice" && (
          <div className="space-y-2 text-sm">
            <div className="text-[11px] font-bold text-muted">
              فاکتور #{Number(data.invoiceId).toLocaleString("fa-IR")}
              {data.edited ? " · ویرایش‌شده" : ""}
            </div>
            {Array.isArray(data.items) && data.items.length > 0 && (
              <div className="space-y-1.5">
                {data.items.map((it: any, i: number) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 border-b border-line/50 pb-1.5 last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {it.title}
                        {Number(it.quantity) > 1 && (
                          <span className="mr-1 text-[11px] font-normal text-muted">
                            × {Number(it.quantity).toLocaleString("fa-IR")}
                          </span>
                        )}
                      </div>
                      {it.note && (
                        <div className="text-[11px] leading-5 text-muted">
                          {it.note}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 whitespace-nowrap">
                      {money(
                        Number(it.total) > 0
                          ? Number(it.total)
                          : Number(it.unitPrice) * (Number(it.quantity) || 1),
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between border-t border-line pt-2 font-bold">
              <span>مبلغ این فاکتور</span>
              <span className="text-accent">{money(data.amount)}</span>
            </div>
            {isOperator && (
              <div className="flex items-center justify-between text-[11px] text-success">
                <span>سهم شما پس از کمیسیون</span>
                {share === null ? (
                  <span className="text-muted">در حال محاسبه...</span>
                ) : (
                  <span>{money(share)}</span>
                )}
              </div>
            )}
          </div>
        )}

        {/* درخواست پرداخت — دکمه پرداخت اینجاست */}
        {message.meta === "payment_request" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span>مبلغ قابل پرداخت</span>
              <span className="font-bold text-accent">
                {money(data.amount)}
              </span>
            </div>
            {paid ? (
              <p className="rounded-lg bg-success/10 px-3 py-2 text-center text-xs font-bold text-success">
                این فاکتور پرداخت شده است ✓
              </p>
            ) : cancelled ? (
              <p className="rounded-lg bg-panel2 px-3 py-2 text-center text-xs font-bold text-muted">
                این فاکتور مرجوع شده است
              </p>
            ) : superseded ? (
              <p className="rounded-lg bg-panel2 px-3 py-2 text-center text-xs font-bold text-muted">
                این درخواست با مبلغ به‌روز فاکتور جایگزین شده است
              </p>
            ) : isCustomer ? (
              <button
                className="btn-primary w-full"
                disabled={paying}
                onClick={onPay}
              >
                <Icon name="wallet" size={15} />
                {paying ? "در حال پرداخت..." : "پرداخت از کیف پول"}
              </button>
            ) : (
              <p className="rounded-lg bg-panel2 px-3 py-2 text-center text-xs text-muted">
                در انتظار پرداخت مشتری
              </p>
            )}
          </div>
        )}

        {/* پرداخت انجام‌شده */}
        {message.meta === "payment" && (
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 font-bold">
              <Icon name="check" size={15} className="text-success" />
              پرداخت از کیف پول
            </span>
            <span className="font-bold text-success">{money(data.amount)}</span>
          </div>
        )}

        {/* پایان کار — بدون مبلغ (تقسیم‌بندی مالی به مشتری نشان داده نمی‌شود) */}
        {message.meta === "release" && (
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 font-bold">
              <Icon name="check" size={15} className="text-success" />
              کار تکمیل و وجه آزاد شد
            </span>
            <Icon name="check" size={15} className="text-success" />
          </div>
        )}

        {/* نظر و بازخورد — ستاره انیمیشنی + متن */}
        {(message.meta === "rating" || message.meta === "customer_rating") && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Stars value={Number(data.rating) || 0} />
              <span className="text-[11px] font-bold text-muted">
                {message.meta === "customer_rating"
                  ? "نظر اپراتور درباره همکاری شما"
                  : data.by === "operator"
                    ? "نظر اپراتور"
                    : "نظر مشتری"}
              </span>
            </div>
            {data.comment ? (
              <p className="whitespace-pre-wrap rounded-lg bg-panel/60 p-3 text-sm leading-7">
                {data.comment}
              </p>
            ) : (
              <p className="text-[11px] text-muted">بدون توضیح</p>
            )}
          </div>
        )}

        {/* تایید دریافت کار — فرم در پاپ‌آپ هدر چت باز می‌شود */}
        {message.meta === "confirm_request" &&
          (completed ? (
            <p className="rounded-lg bg-success/10 px-3 py-2 text-center text-xs font-bold text-success">
              این کار تایید شد ✓
            </p>
          ) : isCustomer ? (
            <button
              className="btn-primary w-full"
              onClick={() => window.dispatchEvent(new CustomEvent("afagh:rate"))}
            >
              <Icon name="star" size={15} />
              تایید کار و ثبت امتیاز
            </button>
          ) : (
            <p className="rounded-lg bg-panel2 px-3 py-2 text-center text-xs text-muted">
              در انتظار تایید مشتری
            </p>
          ))}

        {message.body && (
          <p className="mt-2 text-[11px] leading-5 text-muted">{message.body}</p>
        )}
      </div>
    </div>
  );
}
