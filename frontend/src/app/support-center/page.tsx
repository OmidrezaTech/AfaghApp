"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";
import SupportChat from "@/components/SupportChat";
import Icon from "@/components/Icon";
import { Alert, Empty, Spinner } from "@/components/ui";
import { faDate } from "@/lib/types";

interface RequestItem {
  id: number;
  title: string;
  status: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  hasUnread: boolean;
}

export default function SupportCenterPage() {
  const [items, setItems] = useState<RequestItem[] | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api
        .get<RequestItem[]>("/api/support/requests")
        .then((rows) => setItems(rows))
        .catch((e) => {
          setError(e.message);
          setItems([]);
        }),
    [],
  );
  useEffect(() => {
    load();
    const refresh = () => load();
    window.addEventListener("afagh:support:new-message", refresh);
    return () =>
      window.removeEventListener("afagh:support:new-message", refresh);
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim() || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const item = await api.post<RequestItem>("/api/support/requests", {
        title,
        body,
      });
      setTitle("");
      setBody("");
      setCreating(false);
      setActiveId(item.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const closeDetail = useCallback(() => {
    setCreating(false);
    setActiveId(null);
  }, []);
  useWorkspaceHeader(
    {
      title: creating
        ? "درخواست پشتیبانی"
        : items?.find((item) => item.id === activeId)?.title,
      backLabel: "بازگشت به گفتگوهای پشتیبانی",
      onBack: closeDetail,
    },
    creating || activeId !== null,
  );

  if (!items) return <Spinner />;
  const active = items.find((x) => x.id === activeId);
  return (
    <div
      className={
        "support-center-page " +
        (activeId !== null || creating ? "has-active-conversation" : "")
      }
    >
      <div className="support-center-heading flex items-center justify-between gap-3">
        <div>
          <h1 className="page-title">پشتیبانی</h1>
          <p className="mt-1 text-sm text-muted">
            برای هر موضوع، یک گفتگوی جدا باز کنید تا پیگیری آن ساده بماند.
          </p>
        </div>
        <button
          className="btn-primary shrink-0"
          onClick={() => {
            setCreating(true);
            setActiveId(null);
          }}
        >
          <Icon name="plus" size={16} /> درخواست جدید
        </button>
      </div>
      {error && <Alert>{error}</Alert>}
      <div
        className={`support-center-layout ${activeId !== null || creating ? "has-active-conversation" : ""}`}
      >
        <aside
          className={`support-center-list ${activeId !== null || creating ? "hidden md:flex" : ""} card !p-0 overflow-hidden`}
        >
          <div className="border-b border-line px-4 py-3 font-bold">
            گفتگوهای من
          </div>
          {items.length === 0 ? (
            <div className="p-5">
              <Empty text="هنوز درخواستی ثبت نکرده‌اید" />
            </div>
          ) : (
            <div className="support-center-list-scroll divide-y divide-line">
              {items.map((x) => (
                <button
                  key={x.id}
                  onClick={() => {
                    setActiveId(x.id);
                    setCreating(false);
                  }}
                  className={`w-full p-4 text-right hover:bg-ink/[.04] ${x.id === activeId ? "bg-ink/[.07]" : ""}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <b className="truncate text-sm">{x.title}</b>
                    {x.hasUnread && (
                      <i className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                    )}
                  </span>
                  <span className="mt-1 flex justify-between gap-2 text-xs text-muted">
                    <span className="truncate">
                      {x.lastMessage || "در انتظار پیام"}
                    </span>
                    <span className="shrink-0">{faDate(x.lastMessageAt)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>
        <section
          className={`support-center-chat-column ${activeId === null && !creating ? "hidden md:flex" : ""}`}
        >
          {creating ? (
            <form
              onSubmit={create}
              className="support-center-create card space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold">ثبت درخواست پشتیبانی</h2>
                <p className="mt-1 text-sm text-muted">
                  عنوان و توضیحات را وارد کنید تا درخواست در فهرست پشتیبانی درست
                  دسته‌بندی شود.
                </p>
              </div>
              <label className="block text-sm font-semibold">
                عنوان درخواست{" "}
                <input
                  required
                  maxLength={160}
                  className="input mt-2 w-full"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً پیگیری پرداخت سفارش"
                />
              </label>
              <label className="block text-sm font-semibold">
                شرح درخواست{" "}
                <textarea
                  required
                  maxLength={5000}
                  rows={6}
                  className="input mt-2 w-full resize-y"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="موضوع را کامل توضیح دهید…"
                />
              </label>
              <button
                disabled={busy || !title.trim() || !body.trim()}
                className="btn-primary"
              >
                {busy ? "در حال ثبت…" : "ثبت و شروع گفتگو"}
              </button>
            </form>
          ) : active ? (
            <div className="support-chat-active">
              <SupportChat
                key={active.id}
                userSide
                requestMode
                conversationId={active.id}
                title={active.title}
              />
            </div>
          ) : (
            <div className="support-center-empty card hidden flex-1 items-center justify-center text-center text-muted md:flex">
              <div>
                <Icon
                  name="chat"
                  size={34}
                  className="mx-auto mb-3 opacity-50"
                />
                <p>یک گفتگو را انتخاب کنید یا درخواست تازه‌ای ثبت کنید.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
