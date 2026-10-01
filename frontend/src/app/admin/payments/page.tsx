"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner } from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";
import { faDate, money } from "@/lib/types";

interface Receipt {
  id: number;
  orderId: number;
  fileUrl: string;
  status: string;
  createdAt: string | null;
}
interface Charge {
  id: number;
  userId: number;
  userName: string | null;
  userPhone: string | null;
  amount: number;
  receiptUrl: string;
  createdAt: string | null;
}
interface Settlement {
  id: number;
  userId: number;
  userName: string | null;
  amount: number;
  sheba: string;
  status: string;
  createdAt: string | null;
}

type Tab = "charges" | "receipts" | "settlements";

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: "charges", label: "شارژ کیف پول", icon: "wallet" },
  { key: "receipts", label: "رسید سفارش‌ها", icon: "clip" },
  { key: "settlements", label: "تسویه‌ها", icon: "card" },
];

export default function AdminPayments() {
  const [tab, setTab] = useState<Tab>("charges");
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [charges, setCharges] = useState<Charge[] | null>(null);
  const [settlements, setSettlements] = useState<Settlement[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const load = () => {
    api.get<Charge[]>("/api/wallet/charges/pending").then(setCharges).catch(() => setCharges([]));
    api.get<Receipt[]>("/api/payments/receipts/pending").then(setReceipts).catch(() => setReceipts([]));
    api.get<Settlement[]>("/api/wallet/settlements/pending").then(setSettlements).catch(() => setSettlements([]));
  };
  useEffect(() => {
    load();
    // real-time: رخداد staff لیست‌ها را بدون لود رفرش می‌کند
    const refresh = () => load();
    window.addEventListener("afagh:staff:refresh", refresh);
    return () => window.removeEventListener("afagh:staff:refresh", refresh);
  }, []);

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 3000);
  };

  const review = async (id: number, approve: boolean) => {
    setError("");
    setOk("");
    try {
      await api.post(`/api/payments/receipts/${id}/review`, { approve, note: "" });
      flash(approve ? "رسید تایید و پول به صندوق امانی منتقل شد" : "رسید رد شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const reviewSettlement = async (id: number, approve: boolean) => {
    setError("");
    setOk("");
    try {
      await api.post(`/api/wallet/settlements/${id}/review`, { approve, note: "" });
      flash(approve ? "تسویه انجام شد" : "درخواست رد شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const reviewCharge = async (id: number, approve: boolean) => {
    setError("");
    setOk("");
    try {
      await api.post(`/api/wallet/charges/${id}/review`, { approve, note: "" });
      flash(approve ? "شارژ تایید و به کیف پول کاربر اضافه شد" : "درخواست شارژ رد شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const counts: Record<Tab, number | null> = {
    charges: charges?.length ?? null,
    receipts: receipts?.length ?? null,
    settlements: settlements?.length ?? null,
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">مدیریت مالی</h1>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* تب‌ها */}
      <div className="card flex overflow-hidden p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-sm transition-colors ${
              tab === t.key ? "bg-brand font-bold text-white" : "text-muted hover:bg-white/5"
            }`}
          >
            <Icon name={t.icon} size={15} />
            <span className="whitespace-nowrap">{t.label}</span>
            {counts[t.key] != null && counts[t.key]! > 0 && (
              <span
                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-black ${
                  tab === t.key ? "bg-white/20 text-white" : "bg-brand/15 text-brand"
                }`}
              >
                {counts[t.key]}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ===== تب شارژ کیف پول ===== */}
      {tab === "charges" &&
        (charges === null ? (
          <Spinner />
        ) : charges.length === 0 ? (
          <Empty text="درخواست شارژی در انتظار نیست" />
        ) : (
          <div className="space-y-3">
            {charges.map((c) => (
              <div key={c.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <a href={fileUrl(c.receiptUrl) ?? "#"} target="_blank" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl(c.receiptUrl) ?? ""}
                    alt="رسید شارژ"
                    className="h-24 w-32 rounded-xl border border-line object-cover"
                  />
                </a>
                <div className="flex-1 text-sm">
                  <div className="font-bold text-success">{money(c.amount)}</div>
                  <div className="text-xs text-muted">
                    {c.userName} · <span dir="ltr">{c.userPhone}</span>
                  </div>
                  <div className="text-[11px] text-muted">{faDate(c.createdAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-success" onClick={() => reviewCharge(c.id, true)}>
                    <Icon name="check" size={15} /> تایید و شارژ
                  </button>
                  <button className="btn-danger" onClick={() => reviewCharge(c.id, false)}>
                    <Icon name="x" size={15} /> رد
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* ===== تب رسید سفارش‌ها ===== */}
      {tab === "receipts" &&
        (receipts === null ? (
          <Spinner />
        ) : receipts.length === 0 ? (
          <Empty text="رسیدی در انتظار نیست" />
        ) : (
          <div className="space-y-3">
            {receipts.map((r) => (
              <div key={r.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <a href={fileUrl(r.fileUrl) ?? "#"} target="_blank" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl(r.fileUrl) ?? ""}
                    alt="رسید"
                    className="h-24 w-32 rounded-xl border border-line object-cover"
                  />
                </a>
                <div className="flex-1 text-sm">
                  <div className="font-bold">سفارش #{r.orderId}</div>
                  <div className="text-xs text-muted">{faDate(r.createdAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-success" onClick={() => review(r.id, true)}>
                    <Icon name="check" size={15} /> تایید واریز
                  </button>
                  <button className="btn-danger" onClick={() => review(r.id, false)}>
                    <Icon name="x" size={15} /> رد
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* ===== تب تسویه‌ها ===== */}
      {tab === "settlements" &&
        (settlements === null ? (
          <Spinner />
        ) : settlements.length === 0 ? (
          <Empty text="درخواست تسویه‌ای نیست" />
        ) : (
          <div className="space-y-3">
            {settlements.map((s) => (
              <div key={s.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex-1 text-sm">
                  <div className="font-bold text-success">{money(s.amount)}</div>
                  <div className="text-xs text-muted" dir="ltr">{s.sheba}</div>
                  <div className="text-[11px] text-muted">
                    {s.userName ?? `کاربر #${s.userId}`} · {faDate(s.createdAt)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-success" onClick={() => reviewSettlement(s.id, true)}>
                    <Icon name="check" size={15} /> واریز شد
                  </button>
                  <button className="btn-danger" onClick={() => reviewSettlement(s.id, false)}>
                    <Icon name="x" size={15} /> رد
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
