"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { faDate, money, REVIEW_FA, type ChatMessage } from "@/lib/types";
import Icon, { type IconName } from "@/components/Icon";
import VaultPicker from "@/components/VaultPicker";
import { Alert, Empty } from "@/components/ui";
import Dialog from "@/components/Dialog";
import MessageComposer, {
  type MessagePayload,
} from "@/components/messenger/MessageComposer";
import { chatDay, imageAttachment, initials } from "@/lib/chatPresentation";
import { normalizeSearch } from "@/lib/servicePresentation";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";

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
  const sharedHeader = useWorkspaceHeader(
    {
      title: conversationTitle || "گفتگوی درخواست",
      backHref,
      backLabel: "بازگشت به فهرست گفتگوها",
    },
    !!backHref,
  );
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");
  const [vaultOpen, setVaultOpen] = useState(false);
  const [reviewing, setReviewing] = useState(0);
  const [paying, setPaying] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [filesOpen, setFilesOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [newMessageId, setNewMessageId] = useState<number | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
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
        .get<{ id?: number; operatorAmount?: number }>(
          `/api/orders/${orderId}/invoice`,
        )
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
    let alive = true;
    setLoading(true);
    const loadMessages = () => {
      setError("");
      api
        .get<ChatMessage[]>(`/api/orders/${orderId}/chat`)
        .then((list) => {
          if (alive) setMessages(list);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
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
        setNewMessageId(data.message.id);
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
    const onLocalNew = (event: Event) => {
      const detail = (
        event as CustomEvent<{ orderId: number; message: ChatMessage }>
      ).detail;
      if (detail?.message) onNew(detail);
    };
    const onLocalReview = (event: Event) => {
      const detail = (
        event as CustomEvent<{ orderId: number; message: ChatMessage }>
      ).detail;
      if (detail?.message) onReview(detail);
    };
    socket?.on("message:new", onNew);
    socket?.on("message:review", onReview);
    window.addEventListener("afagh:order:accepted", onAccepted);
    window.addEventListener("afagh:message:new", onLocalNew);
    window.addEventListener("afagh:message:review", onLocalReview);
    return () => {
      alive = false;
      socket?.off("message:new", onNew);
      socket?.off("message:review", onReview);
      window.removeEventListener("afagh:order:accepted", onAccepted);
      window.removeEventListener("afagh:message:new", onLocalNew);
      window.removeEventListener("afagh:message:review", onLocalReview);
    };
  }, [orderId]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const scrollToBottom = (smooth = false) => {
    const area = scrollRef.current;
    if (!area) return;
    area.scrollTo({
      top: area.scrollHeight,
      behavior:
        smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "auto",
    });
  };
  const onScroll = () => {
    const area = scrollRef.current;
    if (!area) return;
    const nearBottom =
      area.scrollHeight - area.scrollTop - area.clientHeight < 100;
    stickToBottom.current = nearBottom;
    setAwayFromBottom(!nearBottom);
  };
  useEffect(() => {
    if (!loading && stickToBottom.current && !searchOpen) {
      const frame = requestAnimationFrame(() => scrollToBottom());
      return () => cancelAnimationFrame(frame);
    }
  }, [messages.length, loading, searchOpen]);
  useEffect(() => {
    const content = contentRef.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current) scrollToBottom();
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!optionsOpen) return;
    const outside = (event: PointerEvent) => {
      if (!optionsRef.current?.contains(event.target as Node))
        setOptionsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOptionsOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [optionsOpen]);
  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);
  const matchIds = useMemo(() => {
    const term = normalizeSearch(search);
    return term
      ? messages
          .filter((message) =>
            normalizeSearch(
              `${message.body || ""} ${message.title || ""} ${message.fileName || ""}`,
            ).includes(term),
          )
          .map((message) => message.id)
      : [];
  }, [messages, search]);
  useEffect(() => setMatchIndex(0), [search]);
  useEffect(() => {
    const area = scrollRef.current;
    const target = area?.querySelector<HTMLElement>(
      `[data-message-id="${matchIds[matchIndex]}"]`,
    );
    if (!searchOpen || !area || !target) return;
    stickToBottom.current = false;
    const top =
      area.scrollTop +
      target.getBoundingClientRect().top -
      area.getBoundingClientRect().top -
      area.clientHeight / 2 +
      target.clientHeight / 2;
    area.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }, [searchOpen, search, matchIndex, matchIds]);
  const closeSearch = () => {
    setSearchOpen(false);
    setSearch("");
    searchButton.current?.focus();
  };
  const sendMessage = async ({ body, file }: MessagePayload) => {
    const form = new FormData();
    if (body.trim()) form.append("body", body);
    if (file) form.append("file", file);
    const message = await api.postForm<ChatMessage>(
      `/api/orders/${orderId}/chat`,
      form,
    );
    stickToBottom.current = true;
    setNewMessageId(message.id);
    push([message]);
    window.dispatchEvent(new CustomEvent("afagh:inbox:refresh"));
  };
  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.body);
      setCopiedId(message.id);
    } catch {
      setError("کپی پیام انجام نشد. می‌توانید متن پیام را انتخاب و کپی کنید.");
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
      const paymentInvoiceId = (m.data as Record<string, any> | null)
        ?.invoiceId;
      return invoiceId == null || paymentInvoiceId === invoiceId;
    });
  };

  const cancelledAfter = (messageId: number) => {
    const request = messages.find((m) => m.id === messageId);
    const invoiceId = (request?.data as Record<string, any> | null)?.invoiceId;
    return messages.some((m) => {
      if (m.id <= messageId || m.meta !== "invoice_cancelled") return false;
      const cancelledInvoiceId = (m.data as Record<string, any> | null)
        ?.invoiceId;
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
    <div className="instant-chat">
      <header className="conversation-header">
        {backHref && !sharedHeader && (
          <Link
            href={backHref}
            scroll={false}
            className="chat-icon-button conversation-back"
            aria-label="بازگشت به فهرست گفتگوها"
          >
            <Icon name="back" size={23} />
          </Link>
        )}
        <button
          type="button"
          className="conversation-person"
          onClick={onConversationInfoClick}
          disabled={!onConversationInfoClick}
          aria-label="اطلاعات بیشتر درباره سفارش و مخاطب"
        >
          <span className="conversation-avatar">
            {initials(name || "آفاق")}
            {online && <i />}
          </span>
          <span>
            <strong>{name || "گفتگو"}</strong>
            <small data-online={online}>{online ? "آنلاین" : "آفلاین"}</small>
          </span>
        </button>
        <div className="conversation-header-tools">
          <button
            ref={searchButton}
            type="button"
            className="chat-icon-button"
            aria-label="جستجو در این گفتگو"
            aria-expanded={searchOpen}
            onClick={() => {
              setSearchOpen(!searchOpen);
              setOptionsOpen(false);
            }}
          >
            <Icon name="search" size={22} />
          </button>
          <div className="conversation-options" ref={optionsRef}>
            <button
              type="button"
              className="chat-icon-button"
              aria-label="گزینه‌های گفتگو"
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen(!optionsOpen)}
            >
              <Icon name="more" size={23} />
            </button>
            {optionsOpen && (
              <div
                className="conversation-options-menu"
                role="group"
                aria-label="گزینه‌های گفتگو"
              >
                <button
                  type="button"
                  onClick={() => {
                    setFilesOpen(true);
                    setOptionsOpen(false);
                  }}
                >
                  <Icon name="clip" size={18} />
                  فایل‌های گفتگو
                </button>
                {onConversationInfoClick && (
                  <button
                    type="button"
                    onClick={() => {
                      setOptionsOpen(false);
                      onConversationInfoClick();
                    }}
                  >
                    <Icon name="info" size={18} />
                    اطلاعات درخواست
                  </button>
                )}
                {onCancel && (
                  <button
                    type="button"
                    className="text-danger"
                    onClick={() => {
                      setOptionsOpen(false);
                      onCancel();
                    }}
                  >
                    <Icon name="x" size={18} />
                    انصراف از درخواست
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="conversation-context">
        <span className="conversation-context-icon">
          <Icon name="briefcase" size={18} />
        </span>
        <span>
          <strong>{conversationTitle || "گفتگوی درخواست"}</strong>
          <small>
            درخواست {orderId.toLocaleString("fa-IR")}
            {orderStatus ? ` · ${orderStatus}` : ""}
          </small>
        </span>
        <div className="conversation-task-actions">
          {onInvoice && (
            <HeaderAction
              icon="receipt"
              label={invoiceLabel}
              onClick={onInvoice}
              tone="accent"
            />
          )}
          {onDeliver && (
            <HeaderAction
              icon="check"
              label="تحویل"
              onClick={onDeliver}
              tone="primary"
            />
          )}
          {onRate && (
            <HeaderAction
              icon="check"
              label="تایید کار"
              onClick={onRate}
              tone="primary"
            />
          )}
          {onRateCustomer && (
            <HeaderAction
              icon="star"
              label="امتیاز به مشتری"
              onClick={onRateCustomer}
            />
          )}
          {onComplaint && (
            <HeaderAction icon="gavel" label="شکایت" onClick={onComplaint} />
          )}
        </div>
      </div>
      {searchOpen && (
        <div className="conversation-search">
          <Icon name="search" size={18} />
          <input
            aria-label="جستجو در پیام‌ها"
            placeholder="جستجو در پیام‌ها و فایل‌ها..."
            value={search}
            autoFocus
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeSearch();
              if (event.key === "Enter" && matchIds.length)
                setMatchIndex((index) => (index + 1) % matchIds.length);
            }}
          />
          <span role="status">
            {search
              ? matchIds.length
                ? `${Math.min(matchIndex + 1, matchIds.length).toLocaleString("fa-IR")} از ${matchIds.length.toLocaleString("fa-IR")}`
                : "نتیجه‌ای نیست"
              : ""}
          </span>
          <button
            type="button"
            className="chat-icon-button"
            aria-label="نتیجه قبلی"
            disabled={matchIds.length < 2}
            onClick={() =>
              setMatchIndex(
                (index) => (index - 1 + matchIds.length) % matchIds.length,
              )
            }
          >
            <Icon name="up" size={17} />
          </button>
          <button
            type="button"
            className="chat-icon-button"
            aria-label="نتیجه بعدی"
            disabled={matchIds.length < 2}
            onClick={() =>
              setMatchIndex((index) => (index + 1) % matchIds.length)
            }
          >
            <Icon name="down" size={17} />
          </button>
          <button
            type="button"
            className="chat-icon-button"
            aria-label="بستن جستجوی پیام‌ها"
            onClick={closeSearch}
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      )}
      {error && (
        <div className="conversation-error">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="message-scroll-area">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="message-history"
          role="log"
          aria-label="پیام‌های سفارش"
          aria-live="polite"
          aria-busy={loading}
        >
          <div ref={contentRef} className="message-history-content">
            {loading ? (
              <ChatSkeleton />
            ) : (
              !messages.length && (
                <div className="conversation-empty">
                  <span>
                    <Icon name="chat" size={30} />
                  </span>
                  <strong>گفتگو از اینجا شروع می‌شود</strong>
                  <p>
                    پیام یا مدارک درخواست را بفرستید تا هماهنگی را پیش ببریم.
                  </p>
                </div>
              )
            )}
            {messages.map((message, index) => {
              const mine = message.senderId === user?.id;
              const day = chatDay(message.createdAt);
              const separator =
                index === 0 || day !== chatDay(messages[index - 1].createdAt);
              const system = message.kind === "system";
              return (
                <Fragment key={message.id}>
                  {separator && (
                    <div className="message-day">
                      <span>{day}</span>
                    </div>
                  )}
                  <div
                    data-message-id={message.id}
                    data-new={newMessageId === message.id || undefined}
                    className={`message-row ${mine ? "is-mine" : "is-incoming"} ${system ? "is-system" : ""} ${matchIds[matchIndex] === message.id && search ? "is-search-result" : ""}`}
                  >
                    {system && message.meta ? (
                      <SystemCard
                        message={message}
                        isOperator={canReview}
                        isCustomer={isCustomer}
                        paid={paidAfter(message.id)}
                        cancelled={cancelledAfter(message.id)}
                        superseded={supersededAfter(message.id)}
                        paying={paying}
                        onPay={payFromWallet}
                        completed={completedAfter(message.id)}
                        share={
                          (message.data as Record<string, any> | null)
                            ?.invoiceId === shareInvoiceId
                            ? share
                            : null
                        }
                      />
                    ) : (
                      <>
                        <div className="message-bubble">
                          {message.title && (
                            <strong className="message-title">
                              {message.title}
                            </strong>
                          )}
                          {message.body && (
                            <p className="message-text" dir="auto">
                              <MessageText
                                value={message.body}
                                query={search}
                              />
                            </p>
                          )}
                          {message.fileUrl && (
                            <a
                              href={fileUrl(message.fileUrl) || "#"}
                              target="_blank"
                              rel="noreferrer"
                              className={`message-attachment ${imageAttachment(message.fileName || message.fileUrl) ? "has-image" : ""}`}
                            >
                              {imageAttachment(
                                message.fileName || message.fileUrl,
                              ) ? (
                                <img
                                  src={fileUrl(message.fileUrl) || ""}
                                  alt={message.fileName || "تصویر پیوست"}
                                  loading="lazy"
                                  onLoad={() => {
                                    if (stickToBottom.current) scrollToBottom();
                                  }}
                                />
                              ) : (
                                <span className="message-file-symbol">
                                  <Icon name="doc" size={26} />
                                </span>
                              )}
                              <span>
                                <strong dir="auto">
                                  {message.fileName || "فایل پیوست"}
                                </strong>
                                <small>باز کردن فایل</small>
                              </span>
                              <Icon name="download" size={18} />
                            </a>
                          )}
                          {message.reviewStatus &&
                            message.reviewStatus !== "none" && (
                              <div className="message-document-review">
                                <span
                                  className={`badge ${message.reviewStatus === "approved" ? "bg-success/10 text-success" : message.reviewStatus === "rejected" ? "bg-danger/10 text-danger" : "bg-warn/10 text-warn"}`}
                                >
                                  مدرک: {REVIEW_FA[message.reviewStatus]}
                                </span>
                                {message.reviewNote && (
                                  <p>{message.reviewNote}</p>
                                )}
                                {canReview &&
                                  message.reviewStatus === "pending" && (
                                    <div>
                                      <button
                                        type="button"
                                        className="btn-success btn-sm"
                                        disabled={reviewing === message.id}
                                        onClick={() =>
                                          reviewDoc(message.id, true)
                                        }
                                      >
                                        تایید مدرک
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-danger btn-sm"
                                        disabled={reviewing === message.id}
                                        onClick={() =>
                                          reviewDoc(message.id, false)
                                        }
                                      >
                                        رد مدرک
                                      </button>
                                    </div>
                                  )}
                              </div>
                            )}
                          <span className="message-time">
                            <time
                              dateTime={message.createdAt || undefined}
                              title={faDate(message.createdAt)}
                            >
                              {faTime(message.createdAt)}
                            </time>
                            {mine && !system && (
                              <Icon
                                name="check"
                                size={13}
                                className="message-sent-check"
                              />
                            )}
                          </span>
                        </div>
                        {message.body && !system && (
                          <button
                            type="button"
                            className="message-copy chat-icon-button"
                            aria-label={
                              copiedId === message.id
                                ? "پیام کپی شد"
                                : "کپی متن پیام"
                            }
                            title={
                              copiedId === message.id ? "کپی شد" : "کپی متن"
                            }
                            onClick={() => copyMessage(message)}
                          >
                            <Icon
                              name={copiedId === message.id ? "check" : "copy"}
                              size={16}
                            />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
        {awayFromBottom && (
          <button
            type="button"
            className="message-scroll-bottom chat-icon-button"
            aria-label="رفتن به آخرین پیام"
            onClick={() => {
              stickToBottom.current = true;
              scrollToBottom(true);
            }}
          >
            <Icon name="down" size={21} />
          </button>
        )}
      </div>
      {!isStaff && lockedByComplaint && (
        <div className="conversation-closed">
          <Icon name="lock" size={17} />
          <div>
            <strong>گفتگو برای حفظ سوابق بسته است</strong>
            <span>ادامهٔ پیگیری و ارسال دفاعیه در صفحهٔ شکایت انجام می‌شود.</span>
          </div>
          <Link href={complaintsHref(user?.role)} className="text-link">
            پیگیری شکایت
            <Icon name="forward" size={14} />
          </Link>
        </div>
      )}
      {!isStaff && readOnly && !lockedByComplaint && (
        <div className="conversation-closed">
          <Icon name="lock" size={17} />
          <span>{closedMessage}</span>
        </div>
      )}
      {isStaff && (
        <div className="conversation-closed">
          <Icon name="eye" size={17} />
          <span>گفتگو برای شما فقط‌خواندنی است.</span>
        </div>
      )}
      {!isStaff && !readOnly && !lockedByComplaint && (
        <MessageComposer
          draftKey={`afagh-draft:${user?.id}:order:${orderId}`}
          label="پیام سفارش"
          onSend={sendMessage}
          onVault={() => setVaultOpen(true)}
        />
      )}
      <VaultPicker
        open={vaultOpen}
        orderId={orderId}
        onClose={() => setVaultOpen(false)}
        onSent={(list) => {
          push(list as ChatMessage[]);
          window.dispatchEvent(new CustomEvent("afagh:inbox:refresh"));
        }}
      />
      <Dialog
        open={filesOpen}
        onClose={() => setFilesOpen(false)}
        title="فایل‌های گفتگو"
        drawer
      >
        <div className="conversation-shared-files nav-scroll">
          {messages.filter((message) => message.fileUrl).length ? (
            messages
              .filter((message) => message.fileUrl)
              .map((message) => (
                <a
                  key={message.id}
                  href={fileUrl(message.fileUrl) || "#"}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    {imageAttachment(message.fileName || message.fileUrl) ? (
                      <img
                        src={fileUrl(message.fileUrl) || ""}
                        alt=""
                        loading="lazy"
                      />
                    ) : (
                      <Icon name="doc" size={24} />
                    )}
                  </span>
                  <div>
                    <strong dir="auto">
                      {message.fileName || "فایل پیوست"}
                    </strong>
                    <small>{faDate(message.createdAt)}</small>
                  </div>
                  <Icon name="download" size={17} />
                </a>
              ))
          ) : (
            <Empty
              icon="clip"
              title="هنوز فایلی ارسال نشده"
              text="فایل‌های ارسالی این گفتگو در این بخش در دسترس خواهند بود."
            />
          )}
        </div>
      </Dialog>
    </div>
  );
}

function MessageText({ value, query }: { value: string; query: string }) {
  const term = normalizeSearch(query);
  const index = term ? normalizeSearch(value).indexOf(term) : -1;
  return index < 0 ? (
    <>{value}</>
  ) : (
    <>
      {value.slice(0, index)}
      <mark>{value.slice(index, index + term.length)}</mark>
      {value.slice(index + term.length)}
    </>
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
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="در حال بارگذاری گفتگو"
    >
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
      <p className="pt-2 text-center text-[13px] text-muted">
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
      className={`${tones[tone]} btn-sm inline-flex shrink-0 items-center gap-1 !px-2.5 !py-1.5 text-[13px] font-bold whitespace-nowrap`}
    >
      <Icon name={icon} size={14} className="shrink-0" />
      {short ?? label}
    </button>
  );
}

const META_FA: Record<string, { label: string; icon: IconName; tone: string }> =
  {
    invoice: { label: "فاکتور", icon: "clip", tone: "text-accent" },
    invoice_cancelled: {
      label: "فاکتور مرجوع شد",
      icon: "clip",
      tone: "text-muted",
    },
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
        <div className="mb-2 flex items-center gap-2 text-[13px] font-bold">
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
            <div className="text-[13px] font-bold text-muted">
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
                          <span className="mr-1 text-[13px] font-normal text-muted">
                            × {Number(it.quantity).toLocaleString("fa-IR")}
                          </span>
                        )}
                      </div>
                      {it.note && (
                        <div className="text-[13px] leading-5 text-muted">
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
              <div className="flex items-center justify-between text-[13px] text-success">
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
              <span className="text-[13px] font-bold text-muted">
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
              <p className="text-[13px] text-muted">بدون توضیح</p>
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
              onClick={() =>
                window.dispatchEvent(new CustomEvent("afagh:rate"))
              }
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
          <p className="mt-2 text-[13px] leading-5 text-muted">
            {message.body}
          </p>
        )}
      </div>
    </div>
  );
}
