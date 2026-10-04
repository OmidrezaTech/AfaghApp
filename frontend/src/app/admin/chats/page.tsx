"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Empty, Spinner, Alert } from "@/components/ui";
import Icon from "@/components/Icon";
import Dialog from "@/components/Dialog";
import JalaliDatePicker, { jalaliToIso } from "@/components/JalaliDatePicker";
import { faDate } from "@/lib/types";

interface ConversationRow {
  id: number;
  orderId: number;
  customerId: number;
  operatorId: number | null;
  orderTitle: string | null;
  orderStatus: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerOnline: boolean;
  operatorName: string | null;
  operatorPhone: string | null;
  operatorOnline: boolean;
  startedAt: string | null;
  lastMessageAt: string | null;
  lastMessageBody: string | null;
  messageCount: number;
  isClosed: boolean;
}

interface AdminMessage {
  id: number;
  senderId: number;
  senderName: string | null;
  senderRole: string | null;
  body: string;
  title: string | null;
  meta: string | null;
  fileUrl: string | null;
  fileName: string | null;
  kind: string;
  createdAt: string | null;
}

const ROLE_FA: Record<string, string> = {
  customer: "مشتری",
  operator: "اپراتور",
  institute_manager: "مدیر موسسه",
  admin: "ادمین",
  support: "پشتیبان",
};

export default function AdminChatsPage() {
  const [rows, setRows] = useState<ConversationRow[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [fromJ, setFromJ] = useState("");
  const [toJ, setToJ] = useState("");
  const [fromIso, setFromIso] = useState("");
  const [toIso, setToIso] = useState("");
  const [chatOf, setChatOf] = useState<ConversationRow | null>(null);
  const [chat, setChat] = useState<AdminMessage[] | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // با باز شدن مودال یا رسیدن پیام‌ها، به آخرین پیام اسکرول کن
  useEffect(() => {
    const container = chatBottomRef.current?.parentElement;
    if (chat?.length)
      container?.scrollTo({ top: container.scrollHeight, behavior: "auto" });
  }, [chat]);

  const load = useCallback(() => {
    setError("");
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (fromIso) p.set("date_from", fromIso);
    if (toIso) p.set("date_to", toIso);
    api
      .get<ConversationRow[]>(`/api/admin/conversations?${p.toString()}`)
      .then(setRows)
      .catch((e) => {
        setError(e.message);
        setRows([]);
      });
  }, [q, fromIso, toIso]);

  useEffect(() => {
    const t = setTimeout(load, 300); // debounce سرچ
    return () => clearTimeout(t);
  }, [load]);

  // real-time: پیام جدید → رفرش لیست گفتگوها + مودال چتِ باز (فقط سفارش مربوطه)
  useEffect(() => {
    const onMsg = (e: Event) => {
      load();
      const d = (e as CustomEvent<{ orderId: number }>).detail;
      if (chatOf && d?.orderId === chatOf.orderId) {
        api
          .get<AdminMessage[]>(`/api/admin/orders/${chatOf.orderId}/chat`)
          .then(setChat)
          .catch(() => {});
      }
    };
    const onRefresh = () => load();
    window.addEventListener("afagh:message:new", onMsg);
    window.addEventListener("afagh:staff:refresh", onRefresh);
    return () => {
      window.removeEventListener("afagh:message:new", onMsg);
      window.removeEventListener("afagh:staff:refresh", onRefresh);
    };
  }, [load, chatOf]);

  // تبدیل تاریخ شمسی انتخاب‌شده از تقویم به میلادی برای فیلتر سرور
  useEffect(() => {
    setFromIso(fromJ ? jalaliToIso(fromJ) : "");
  }, [fromJ]);
  useEffect(() => {
    setToIso(toJ ? jalaliToIso(toJ) : "");
  }, [toJ]);

  const openChat = async (c: ConversationRow) => {
    setChatOf(c);
    setChat(null);
    try {
      const msgs = await api.get<AdminMessage[]>(
        `/api/admin/orders/${c.orderId}/chat`,
      );
      setChat(msgs);
    } catch {
      setChat([]);
    }
  };

  const total = rows?.length ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="page-title flex items-center gap-2">
          <Icon name="chat" size={22} className="text-accent" />
          تمام گفتگوها
        </h1>
        {rows && (
          <span className="badge bg-accent/10 text-accent">
            {total.toLocaleString("fa-IR")} گفتگو
          </span>
        )}
      </div>

      {/* سرچ + فیلتر تاریخ شمسی */}
      <div className="space-y-3">
        <div className="relative">
          <Icon
            name="search"
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            aria-label="جستجو"
            className="input pr-4 pl-9"
            placeholder="جستجو: نام مشتری، اپراتور، موبایل یا عنوان سفارش..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="label">از تاریخ (شمسی)</label>
            <JalaliDatePicker
              value={fromJ}
              onChange={setFromJ}
              placeholder="از تاریخ"
              clearable
            />
          </div>
          <div>
            <label className="label">تا تاریخ (شمسی)</label>
            <JalaliDatePicker
              value={toJ}
              onChange={setToJ}
              placeholder="تا تاریخ"
              clearable
            />
          </div>
        </div>
        {(fromJ || toJ || q) && (
          <button
            className="btn-ghost !py-1.5 text-xs"
            onClick={() => {
              setQ("");
              setFromJ("");
              setToJ("");
            }}
          >
            <Icon name="x" size={14} />
            پاک کردن فیلترها
          </button>
        )}
      </div>

      {error && (
        <Alert>
          {error}
          <button className="mr-2 underline" onClick={load}>
            تلاش دوباره
          </button>
        </Alert>
      )}
      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="گفتگویی یافت نشد" />
      ) : (
        <div className="card !p-0 divide-y divide-line overflow-hidden">
          {rows.map((c) => (
            <button
              key={c.id}
              onClick={() => openChat(c)}
              className="block w-full p-4 text-right transition-colors hover:bg-panel2/50"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${c.customerOnline ? "bg-success" : "bg-muted/40"}`}
                  />
                  {c.customerName || "مشتری"}
                  <span className="text-xs font-normal text-muted" dir="ltr">
                    {c.customerPhone}
                  </span>
                </span>
                <span className="text-xs text-muted">#{c.orderId}</span>
              </div>
              <div className="mb-2 flex items-center gap-2 text-xs text-muted">
                <span
                  className={`h-2 w-2 rounded-full ${c.operatorOnline ? "bg-success" : "bg-muted/40"}`}
                />
                اپراتور: {c.operatorName || "—"}
                <span dir="ltr">{c.operatorPhone}</span>
              </div>
              {c.orderTitle && (
                <div className="mb-1 text-xs text-muted">
                  سفارش: {c.orderTitle}
                </div>
              )}
              <div className="mb-1 line-clamp-1 text-xs text-muted">
                {c.lastMessageBody || "—"}
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>شروع: {faDate(c.startedAt)}</span>
                <span>
                  {c.messageCount.toLocaleString("fa-IR")} پیام · آخرین:{" "}
                  {faDate(c.lastMessageAt)}
                </span>
              </div>
              {c.isClosed && (
                <span className="badge mt-2 bg-muted/10 text-muted">
                  بسته‌شده
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* مودال چت: پیام‌های دو طرف */}
      {chatOf !== null && (
        <Dialog
          open
          onClose={() => setChatOf(null)}
          title={`گفتگو #${chatOf.id} · سفارش #${chatOf.orderId}`}
        >
          <p className="border-b border-line px-5 py-3 text-xs text-muted">
            {chatOf.customerName || "مشتری"} ↔ {chatOf.operatorName || "—"}
          </p>
          <div className="dialog-body space-y-3 bg-bg/50">
            {chat === null ? (
              <Spinner />
            ) : chat.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                هنوز پیامی ردوبدل نشده است
              </p>
            ) : (
              chat.map((m) => {
                // نمایش دوطرفه: مشتری راست، اپراتور چپ، پیام سیستمی/ادمین وسط
                const isCustomer =
                  chatOf.customerId != null && m.senderId === chatOf.customerId;
                const isOperator =
                  chatOf.operatorId != null && m.senderId === chatOf.operatorId;
                const isSystem = m.kind === "system";
                const sideLabel = isCustomer
                  ? `${chatOf.customerName || "مشتری"} (مشتری)`
                  : isOperator && !isSystem
                    ? `${chatOf.operatorName || "اپراتور"} (اپراتور)`
                    : `${m.senderName || `کاربر #${m.senderId}`}${m.senderRole ? ` (${ROLE_FA[m.senderRole] || m.senderRole})` : ""}`;
                // ردیفِ هر پیام مثل ChatBox: یک wrapper فلکس با justify درست
                const alignClass = isCustomer
                  ? "justify-start"
                  : isOperator && !isSystem
                    ? "justify-end"
                    : "justify-center";
                const bubbleClass = isCustomer
                  ? "border border-line bg-panel text-ink"
                  : isOperator && !isSystem
                    ? "border border-brand/30 bg-accent/15 text-ink"
                    : "bg-line/40 text-muted";
                return (
                  <div key={m.id} className={`flex ${alignClass}`}>
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${bubbleClass}`}
                    >
                      {!isSystem && (
                        <span className="mb-0.5 block text-[10px] font-bold opacity-70">
                          {sideLabel}
                        </span>
                      )}
                      {m.title && (
                        <span className="mb-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-semibold">
                            {m.title}
                          </span>
                          {m.meta && (
                            <span className="badge bg-accent/10 text-accent">
                              <Icon name="archive" size={11} />
                              {m.meta}
                            </span>
                          )}
                        </span>
                      )}
                      {m.body && (
                        <p className="whitespace-pre-wrap leading-6">
                          {m.body}
                        </p>
                      )}
                      {m.fileUrl && (
                        <a
                          href={fileUrl(m.fileUrl) ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 text-xs text-accent underline"
                        >
                          {m.fileName || "فایل"}
                        </a>
                      )}
                      <span className="mt-1 block text-left text-[10px] opacity-60">
                        {faDate(m.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatBottomRef} />
          </div>

          <div className="border-t border-line bg-panel2 p-3 text-center text-[11px] text-muted">
            نمایش فقط-خواندنی · پیام‌ها از هر دو طرف
          </div>
        </Dialog>
      )}
    </div>
  );
}
