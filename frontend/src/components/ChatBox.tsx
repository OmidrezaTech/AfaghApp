"use client";

import { useEffect, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { faDate, type ChatMessage } from "@/lib/types";
import Icon from "@/components/Icon";
import VaultPicker from "@/components/VaultPicker";
import { Alert, Empty, Spinner } from "@/components/ui";

export default function ChatBox({
  orderId,
  name,
  online = false,
}: {
  orderId: number;
  name?: string;
  online?: boolean;
}) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [vaultOpen, setVaultOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const push = (list: ChatMessage[]) =>
    setMessages((prev) => {
      const known = new Set(prev.map((m) => m.id));
      return [...prev, ...list.filter((m) => !known.has(m.id))];
    });

  useEffect(() => {
    setLoading(true);
    api
      .get<ChatMessage[]>(`/api/orders/${orderId}/chat`)
      .then(setMessages)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));

    const socket = getSocket();
    socket?.emit("join_order", { orderId });
    const onNew = (data: { orderId: number; message: ChatMessage }) => {
      if (data.orderId === orderId) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message],
        );
      }
    };
    socket?.on("message:new", onNew);
    return () => {
      socket?.off("message:new", onNew);
    };
  }, [orderId]);

  useEffect(() => {
    const container = bottomRef.current?.parentElement;
    container?.scrollTo({
      top: container.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [messages.length]);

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

  return (
    <div className="chat-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="flex items-center gap-2 text-sm font-bold">
          {name ? (
            <>
              <span
                className={`h-2.5 w-2.5 rounded-full ${online ? "bg-success" : "bg-muted/40"}`}
              />
              {name}
              <span className="text-xs font-normal text-muted">
                {online ? "آنلاین" : "آفلاین"}
              </span>
            </>
          ) : (
            <>
              <Icon name="chat" size={16} />
              چت سفارش
            </>
          )}
        </span>
        {isStaff && (
          <span className="badge bg-warn/10 text-warn">حالت فقط-خواندنی</span>
        )}
      </div>

      <div
        className="chat-messages"
        role="log"
        aria-label="پیام‌های سفارش"
        aria-live="polite"
      >
        {loading ? (
          <Spinner label="در حال دریافت گفتگو..." />
        ) : (
          !messages.length && (
            <Empty
              icon="chat"
              title="گفتگو را شروع کنید"
              text="توضیحات و مدارک موردنیاز این سفارش را در همین گفتگو ارسال کنید."
            />
          )
        )}
        {messages.map((m) => {
          const mine = m.senderId === user?.id;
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
                  <div className="mb-1 text-[11px] text-muted">
                    کاربر #{m.senderId}
                  </div>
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
                <div className="mt-1 text-[10px] opacity-60">
                  {faDate(m.createdAt)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {!isStaff && (
        <div className="border-t border-line p-3">
          {error && (
            <div className="mb-3">
              <Alert>{error}</Alert>
            </div>
          )}

          {/* نوار سنجاق: آپلود فایل تازه یا برداشتن قلم آماده از بانک مدارک */}
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <label
              className="btn-ghost cursor-pointer !px-3"
              title="ارسال فایل تازه"
            >
              <Icon name="clip" size={16} />
              <span className="text-[12px]">فایل تازه</span>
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
              className="btn-accent"
              onClick={() => setVaultOpen(true)}
              title="ارسال اطلاعات و مدارک ذخیره‌شده، بدون آپلود دوباره"
            >
              <Icon name="archive" size={16} />
              <span className="text-[12px]">از بانک مدارک</span>
            </button>
            <span className="text-[10px] leading-5 text-muted">
              اطلاعات تکراری را از بانک مدارک بفرستید — بدون تایپ یا آپلود
              دوباره.
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              className="input min-w-0 flex-1"
              aria-label="پیام سفارش"
              placeholder="پیام خود را بنویسید..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            />
            <button
              className="btn-primary"
              onClick={send}
              disabled={sending || !text.trim()}
            >
              ارسال
            </button>
          </div>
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
