"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { faDate } from "@/lib/types";
import Icon from "@/components/Icon";
import { Alert, Spinner } from "@/components/ui";

export interface SupportMsg {
  id: number;
  conversationId: number;
  senderId: number;
  senderRole: "user" | "staff";
  body: string;
  fileUrl: string | null;
  fileName: string | null;
  createdAt: string | null;
}

/**
 * پنل چت پشتیبانی - مشترک بین کاربر و تیم پشتیبانی.
 * userSide=true: پیام‌ها از /api/support/conversation/messages
 * userSide=false: پیام‌ها از /api/support/conversations/{id}/messages
 */
export default function SupportChat({
  userSide,
  conversationId,
  title = "پشتیبانی",
  headerExtra,
  requestMode = false,
}: {
  userSide: boolean;
  conversationId?: number | null;
  title?: string;
  headerExtra?: React.ReactNode;
  requestMode?: boolean;
}) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<SupportMsg[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    const path = requestMode
      ? `/api/support/requests/${conversationId}/messages`
      : userSide
      ? "/api/support/conversation/messages"
      : `/api/support/conversations/${conversationId}/messages`;
    api
      .get<SupportMsg[]>(path)
      .then(setMessages)
      .catch((e) => {
        setError(e.message);
        setMessages([]);
      });
  }, [userSide, conversationId, requestMode]);

  useEffect(() => {
    if (!userSide && !conversationId) return;
    load();
  }, [load, userSide, conversationId]);

  // real-time
  useEffect(() => {
    const socket = getSocket();
    const onNew = () => load();
    socket?.on("support:new-message", onNew);
    return () => {
      socket?.off("support:new-message", onNew);
    };
  }, [load]);

  useEffect(() => {
    const container = bottomRef.current?.parentElement;
    container?.scrollTo({
      top: container.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [messages?.length]);

  const send = async (file?: File) => {
    if (sending || (!text.trim() && !file)) return;
    setSending(true);
    setError("");
    try {
      const form = new FormData();
      if (text.trim()) form.append("body", text);
      if (file) form.append("file", file);
      const path = requestMode
        ? `/api/support/requests/${conversationId}/messages`
        : userSide
        ? "/api/support/conversation/messages"
        : `/api/support/conversations/${conversationId}/messages`;
      const msg = await api.postForm<SupportMsg>(path, form);
      setMessages((prev) =>
        prev?.some((m) => m.id === msg.id) ? prev : [...(prev ?? []), msg],
      );
      window.dispatchEvent(new CustomEvent("afagh:support:new-message"));
      setText("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const iAmStaff = user?.role === "admin" || user?.role === "support";

  return (
    <div className="chat-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-sm font-bold">{title}</span>
        {headerExtra}
      </div>

      <div
        className="chat-messages"
        role="log"
        aria-live="polite"
        aria-label="پیام‌های پشتیبانی"
      >
        {messages === null ? (
          <Spinner label="در حال دریافت گفتگو..." />
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted">
            <Icon name="headset" size={30} className="opacity-50" />
            <span className="text-sm">
              اولین پیام را بفرستید - تیم پشتیبانی پاسخ می‌دهد
            </span>
          </div>
        ) : (
          messages.map((m) => {
            const mine = iAmStaff
              ? m.senderRole === "staff"
              : m.senderRole === "user";
            return (
              <div
                key={m.id}
                className={`flex ${mine ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[80%] rounded-xl px-3 py-2 text-sm leading-6 ${
                    mine
                      ? "bg-accent text-[rgb(var(--on-accent-rgb))]"
                      : "bg-panel border border-line"
                  }`}
                >
                  <div className="mb-1 text-[11px] opacity-70">
                    {m.senderRole === "staff" ? "پشتیبانی آفاق‌اپ" : "کاربر"} ·{" "}
                    {faDate(m.createdAt)}
                  </div>
                  {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                  {m.fileUrl && (
                    <a
                      href={fileUrl(m.fileUrl) ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 flex items-center gap-1 text-xs underline"
                    >
                      {m.fileName || "فایل"}
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {error && (
          <div className="mb-3">
            <Alert>{error}</Alert>
          </div>
        )}
        <div className="flex items-center gap-2">
          <label className="btn-ghost cursor-pointer !px-3" title="ارسال فایل">
            <Icon name="clip" size={18} />
            <span className="sr-only">ارسال فایل</span>
            <input
              type="file"
              disabled={sending}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) send(f);
                e.target.value = "";
              }}
            />
          </label>
          <input
            className="input min-w-0 flex-1"
            aria-label="پیام پشتیبانی"
            placeholder="پیام خود را بنویسید..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
          />
          <button
            className="btn-primary"
            disabled={sending || !text.trim()}
            onClick={() => send()}
          >
            ارسال
          </button>
        </div>
      </div>
    </div>
  );
}
