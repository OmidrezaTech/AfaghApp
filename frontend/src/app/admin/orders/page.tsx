"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Empty, Spinner, StatusBadge } from "@/components/ui";
import Icon from "@/components/Icon";
import { faDate, money } from "@/lib/types";

interface Row {
  id: number;
  customerId: number;
  operatorId: number | null;
  categoryName: string | null;
  status: string;
  amount: number;
  commission: number;
  rating: number | null;
  createdAt: string | null;
}

export default function AdminOrders() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [chatOf, setChatOf] = useState<number | null>(null);
  const [chat, setChat] = useState<any[] | null>(null);
  const sp = useSearchParams();

  const load = () => api.get<Row[]>("/api/admin/orders").then(setRows).catch(() => setRows([]));

  useEffect(() => {
    load();
    // real-time: تغییر وضعیت سفارش/سفارش جدید/رخداد تیم → رفرش فوری لیست
    const onRefresh = () => load();
    window.addEventListener("afagh:order:status", onRefresh);
    window.addEventListener("afagh:order:new", onRefresh);
    window.addEventListener("afagh:staff:refresh", onRefresh);
    return () => {
      window.removeEventListener("afagh:order:status", onRefresh);
      window.removeEventListener("afagh:order:new", onRefresh);
      window.removeEventListener("afagh:staff:refresh", onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // پیام جدید در چت سفارشِ باز → رفرش مودال چت
  useEffect(() => {
    if (chatOf === null) return;
    const onMsg = () => api.get<any[]>(`/api/admin/orders/${chatOf}/chat`).then(setChat).catch(() => {});
    window.addEventListener("afagh:message:new", onMsg);
    return () => window.removeEventListener("afagh:message:new", onMsg);
  }, [chatOf]);

  // باز کردن چت از لینک پنل گفتگوها (?chat=orderId)
  useEffect(() => {
    const c = sp.get("chat");
    if (c) openChat(Number(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const openChat = async (orderId: number) => {
    setChatOf(orderId);
    setChat(null);
    const msgs = await api.get<any[]>(`/api/admin/orders/${orderId}/chat`);
    setChat(msgs);
  };

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">همه سفارش‌ها</h1>

      {rows.length === 0 ? (
        <Empty text="سفارشی ثبت نشده" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="p-3 text-right">#</th>
                <th className="p-3 text-right">دسته</th>
                <th className="p-3 text-right">مبلغ</th>
                <th className="p-3 text-right">کمیسیون</th>
                <th className="p-3 text-right">وضعیت</th>
                <th className="p-3 text-right">تاریخ</th>
                <th className="p-3 text-right">چت</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-b border-line/50 last:border-0">
                  <td className="p-3 font-bold">{o.id}</td>
                  <td className="p-3">{o.categoryName ?? "—"}</td>
                  <td className="p-3">{money(o.amount)}</td>
                  <td className="p-3 text-warn">{money(o.commission)}</td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                  <td className="p-3 text-xs text-muted">{faDate(o.createdAt)}</td>
                  <td className="p-3">
                    <button className="text-xs text-accent" onClick={() => openChat(o.id)}>مشاهده</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {chatOf !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setChatOf(null)}>
          <div className="card max-h-[80vh] w-full max-w-lg overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-black">چت سفارش #{chatOf}</h2>
              <button className="text-muted" onClick={() => setChatOf(null)}>✕</button>
            </div>
            {chat === null ? (
              <Spinner />
            ) : chat.length === 0 ? (
              <p className="text-center text-sm text-muted">چتی وجود ندارد</p>
            ) : (
              <div className="space-y-2">
                {chat.map((m) => (
                  <div key={m.id} className="rounded-xl border border-line bg-black p-3 text-sm">
                    <div className="mb-1 text-[11px] text-muted">
                      کاربر #{m.senderId} · {faDate(m.createdAt)}
                    </div>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    {m.fileUrl && (
                      <a href={fileUrl(m.fileUrl) ?? "#"} target="_blank" className="text-xs text-accent underline">
                        📎 فایل
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
