"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { faDate } from "@/lib/types";
import { chatDay, chatTime, imageAttachment } from "@/lib/chatPresentation";
import Icon from "@/components/Icon";
import { Alert, Spinner } from "@/components/ui";
import MessageComposer, {
  type MessagePayload,
} from "@/components/messenger/MessageComposer";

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

export default function SupportChat({
  userSide,
  conversationId,
  title = "پشتیبانی آفاق",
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
  const [error, setError] = useState("");
  const history = useRef<HTMLDivElement>(null);
  const sticky = useRef(true);
  const path = requestMode
    ? `/api/support/requests/${conversationId}/messages`
    : userSide
      ? "/api/support/conversation/messages"
      : `/api/support/conversations/${conversationId}/messages`;
  const load = useCallback(() => {
    api
      .get<SupportMsg[]>(path)
      .then((list) => {
        setMessages(list);
        setError("");
      })
      .catch((event) => {
        setError(event.message);
        setMessages([]);
      });
  }, [path]);
  useEffect(() => {
    if (userSide || conversationId) load();
  }, [load, userSide, conversationId]);
  useEffect(() => {
    const socket = getSocket();
    socket?.on("support:new-message", load);
    return () => {
      socket?.off("support:new-message", load);
    };
  }, [load]);
  useEffect(() => {
    if (sticky.current && history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [messages?.length]);
  const send = async ({ body, file }: MessagePayload) => {
    const form = new FormData();
    if (body.trim()) form.append("body", body);
    if (file) form.append("file", file);
    const message = await api.postForm<SupportMsg>(path, form);
    sticky.current = true;
    setMessages((previous) =>
      previous?.some((item) => item.id === message.id)
        ? previous
        : [...(previous || []), message],
    );
    window.dispatchEvent(new CustomEvent("afagh:support:new-message"));
  };
  const staff = user?.role === "admin" || user?.role === "support";

  return (
    <div className="instant-chat support-instant-chat">
      <header className="conversation-header">
        <span className="conversation-avatar">
          <Icon name="headset" size={25} />
        </span>
        <span className="support-conversation-heading">
          <strong>{title}</strong>
          <small>پیگیری موضوع، در همین گفتگو</small>
        </span>
        {headerExtra}
      </header>
      {error && (
        <div className="conversation-error">
          <Alert>{error}</Alert>
          <button type="button" className="text-link" onClick={load}>
            تلاش دوباره
          </button>
        </div>
      )}
      <div className="message-scroll-area">
        <div
          ref={history}
          className="message-history"
          role="log"
          aria-live="polite"
          aria-label="پیام‌های پشتیبانی"
          onScroll={() => {
            if (history.current)
              sticky.current =
                history.current.scrollHeight -
                  history.current.scrollTop -
                  history.current.clientHeight <
                100;
          }}
        >
          <div className="message-history-content">
            {messages === null ? (
              <Spinner label="در حال دریافت گفتگو..." />
            ) : messages.length === 0 ? (
              <div className="conversation-empty">
                <span>
                  <Icon name="headset" size={29} />
                </span>
                <strong>چطور می‌توانیم کمکتان کنیم؟</strong>
                <p>موضوع را بنویسید یا فایل مرتبط را بفرستید.</p>
              </div>
            ) : (
              messages.map((message, index) => {
                const mine = staff
                  ? message.senderRole === "staff"
                  : message.senderRole === "user";
                const day = chatDay(message.createdAt);
                return (
                  <div key={message.id}>
                    {(index === 0 ||
                      day !== chatDay(messages[index - 1].createdAt)) && (
                      <div className="message-day">
                        <span>{day}</span>
                      </div>
                    )}
                    <div
                      className={`message-row ${mine ? "is-mine" : "is-incoming"}`}
                    >
                      <div className="message-bubble">
                        {message.body && (
                          <p className="message-text" dir="auto">
                            {message.body}
                          </p>
                        )}
                        {message.fileUrl && (
                          <a
                            href={fileUrl(message.fileUrl) || "#"}
                            target="_blank"
                            rel="noreferrer"
                            className={`message-attachment ${imageAttachment(message.fileName || message.fileUrl) ? "is-image" : ""}`}
                          >
                            {imageAttachment(
                              message.fileName || message.fileUrl,
                            ) ? (
                              <img
                                src={fileUrl(message.fileUrl) || ""}
                                alt={message.fileName || "تصویر پیوست"}
                                loading="lazy"
                              />
                            ) : (
                              <span className="message-file-symbol">
                                <Icon name="doc" size={23} />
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
                        <span className="message-time">
                          <time
                            dateTime={message.createdAt || undefined}
                            title={faDate(message.createdAt)}
                          >
                            {chatTime(message.createdAt)}
                          </time>
                          {mine && <Icon name="check" size={13} />}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      <MessageComposer
        key={path}
        draftKey={`afagh-draft:${user?.id}:support:${requestMode ? "request" : "conversation"}:${conversationId || "mine"}`}
        label="پیام پشتیبانی"
        onSend={send}
      />
    </div>
  );
}
