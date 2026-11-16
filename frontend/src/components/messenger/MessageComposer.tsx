"use client";

import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { Alert } from "@/components/ui";

export type MessagePayload = { body: string; file: File | null };
const EMOJI = [
  "👍",
  "🙏",
  "😊",
  "✅",
  "❤️",
  "🌷",
  "👌",
  "🎉",
  "🙂",
  "🤝",
  "📄",
  "✨",
];

/** A draft survives navigation; a picked file is only uploaded after explicit send. */
export default function MessageComposer({
  draftKey,
  label,
  onSend,
  onVault,
}: {
  draftKey: string;
  label: string;
  onSend: (payload: MessagePayload) => Promise<void>;
  onVault?: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const attachmentButton = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const menuId = useId();
  const [hasText, setHasText] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<"attachments" | "emoji" | null>(null);
  const [dragging, setDragging] = useState(false);

  const resize = () => {
    const field = input.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 144)}px`;
  };
  useEffect(() => {
    try {
      const draft = sessionStorage.getItem(draftKey) || "";
      if (input.current) input.current.value = draft;
      setHasText(!!draft.trim());
      resize();
    } catch {
      /* Storage can be disabled by the browser. */
    }
  }, [draftKey]);
  useEffect(() => {
    if (!file?.type.startsWith("image/")) {
      setThumbnail(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setThumbnail(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (!menu) return;
    const frame = requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLButtonElement>(
          ".composer-popover button, .composer-emoji button",
        )
        ?.focus(),
    );
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(null);
        attachmentButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const saveDraft = () => {
    const value = input.current?.value || "";
    setHasText(!!value.trim());
    try {
      value
        ? sessionStorage.setItem(draftKey, value)
        : sessionStorage.removeItem(draftKey);
    } catch {}
    resize();
  };
  const chooseFile = (picked: File) => {
    if (picked.size > 10 * 1024 * 1024) {
      setError("حجم فایل باید کمتر از ۱۰ مگابایت باشد.");
      return;
    }
    setFile(picked);
    setError("");
    setMenu(null);
    input.current?.focus();
  };
  const send = async () => {
    const body = input.current?.value || "";
    if (inFlight.current || (!body.trim() && !file)) return;
    inFlight.current = true;
    setSending(true);
    setError("");
    setMenu(null);
    try {
      await onSend({ body, file });
      if (input.current) input.current.value = "";
      setFile(null);
      setHasText(false);
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      resize();
      input.current?.focus();
    } catch (event: unknown) {
      setError(
        event instanceof Error
          ? event.message
          : "پیام ارسال نشد. دوباره تلاش کنید.",
      );
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return (
    <div
      ref={root}
      className={`message-composer ${dragging ? "is-dragging" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!sending && event.dataTransfer.files[0])
          chooseFile(event.dataTransfer.files[0]);
      }}
    >
      {error && <Alert>{error}</Alert>}
      {file && (
        <div className="composer-file-preview" aria-live="polite">
          {thumbnail ? (
            <img src={thumbnail} alt="پیش‌نمایش پیوست" />
          ) : (
            <span>
              <Icon name="doc" size={24} />
            </span>
          )}
          <div>
            <strong dir="auto">{file.name}</strong>
            <small>
              {(file.size / 1024).toLocaleString("fa-IR", {
                maximumFractionDigits: 0,
              })}{" "}
              کیلوبایت · آمادهٔ ارسال
            </small>
          </div>
          <button
            type="button"
            className="chat-icon-button"
            aria-label="حذف پیوست پیش از ارسال"
            disabled={sending}
            onClick={() => setFile(null)}
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      )}
      {menu === "attachments" && (
        <div
          className="composer-popover"
          id={menuId}
          role="group"
          aria-label="افزودن پیوست"
        >
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              fileInput.current?.click();
            }}
          >
            <span>
              <Icon name="upload" size={20} />
            </span>
            <div>
              <strong>فایل از دستگاه</strong>
              <small>تصویر، سند یا فایل تا ۱۰ مگابایت</small>
            </div>
          </button>
          {onVault && (
            <button
              type="button"
              aria-label="بانک مدارک"
              onClick={() => {
                setMenu(null);
                attachmentButton.current?.focus();
                onVault();
              }}
            >
              <span>
                <Icon name="archive" size={20} />
              </span>
              <div>
                <strong>بانک مدارک</strong>
                <small>مدارکی که قبلاً ذخیره کرده‌اید</small>
              </div>
            </button>
          )}
        </div>
      )}
      {menu === "emoji" && (
        <div className="composer-emoji" role="group" aria-label="انتخاب شکلک">
          {EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`افزودن ${emoji}`}
              onClick={() => {
                if (input.current) {
                  const field = input.current;
                  field.setRangeText(
                    emoji,
                    field.selectionStart,
                    field.selectionEnd,
                    "end",
                  );
                  saveDraft();
                }
                setMenu(null);
                input.current?.focus();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <form
        className="composer-input-row"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <button
          ref={attachmentButton}
          type="button"
          className="chat-icon-button composer-attach"
          aria-label="افزودن پیوست"
          aria-expanded={menu === "attachments"}
          aria-controls={menu === "attachments" ? menuId : undefined}
          disabled={sending}
          onClick={() => setMenu(menu === "attachments" ? null : "attachments")}
        >
          <Icon name="clip" size={22} />
        </button>
        <input
          ref={fileInput}
          aria-label="انتخاب فایل پیوست"
          type="file"
          className="sr-only"
          tabIndex={-1}
          disabled={sending}
          onChange={(event) => {
            if (event.target.files?.[0]) chooseFile(event.target.files[0]);
            event.target.value = "";
          }}
        />
        <textarea
          ref={input}
          rows={1}
          aria-label={label}
          placeholder={
            file ? "توضیحی برای فایل بنویسید..." : "پیام خود را بنویسید..."
          }
          disabled={sending}
          onChange={saveDraft}
          onPaste={(event) => {
            const pasted = event.clipboardData.files[0];
            if (pasted) {
              event.preventDefault();
              chooseFile(pasted);
            }
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="button"
          className="chat-icon-button composer-smile"
          aria-label="انتخاب شکلک"
          aria-expanded={menu === "emoji"}
          disabled={sending}
          onClick={() => setMenu(menu === "emoji" ? null : "emoji")}
        >
          <Icon name="smile" size={22} />
        </button>
        <button
          type="submit"
          className="composer-send"
          aria-label="ارسال پیام"
          title="ارسال پیام؛ Enter برای ارسال و Shift+Enter برای خط جدید"
          disabled={sending || (!hasText && !file)}
        >
          {sending ? (
            <span className="composer-spinner" />
          ) : (
            <Icon name="send" size={21} />
          )}
        </button>
      </form>
    </div>
  );
}
