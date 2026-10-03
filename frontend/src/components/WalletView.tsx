"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import { Alert, Empty, Spinner, StatusBadge } from "@/components/ui";
import { faDate, money, WALLET_KIND_FA, type WalletCharge, type WalletInfo } from "@/lib/types";
import { useAuth } from "@/lib/store";
import Icon from "@/components/Icon";

/** کیف پول: مشتری (شارژ از کارت‌به‌کارت) و اپراتور/موسسه (درآمد + تسویه به شبا) */
export default function WalletView() {
  const { user } = useAuth();
  const [w, setW] = useState<WalletInfo | null>(null);
  const [charges, setCharges] = useState<WalletCharge[]>([]);
  const [amount, setAmount] = useState("");
  const [settleAmount, setSettleAmount] = useState("");
  const [sheba, setSheba] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const isEarner = user?.role === "operator" || user?.role === "institute_manager";

  const load = () => {
    api.get<WalletInfo>("/api/wallet").then(setW).catch(() => setW(null));
    if (!isEarner) {
      api.get<WalletCharge[]>("/api/wallet/charges").then(setCharges).catch(() => setCharges([]));
    }
  };
  useEffect(() => {
    load();
    // real-time: تغییر کیف پول (شارژ/تسویه/پرداخت) بدون لود مجدد صفحه
    const onRefresh = () => load();
    window.addEventListener("afagh:wallet:changed", onRefresh);
    return () => window.removeEventListener("afagh:wallet:changed", onRefresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!w) return <Spinner />;

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 3000);
  };

  const submitCharge = async () => {
    setError("");
    if (!receipt) return setError("تصویر رسید واریز را انتخاب کنید");
    if (!amount || Number(amount) <= 0) return setError("مبلغ را وارد کنید");
    setBusy(true);
    try {
      const form = new FormData();
      form.append("amount", amount);
      form.append("file", receipt);
      await api.postForm("/api/wallet/charges", form);
      flash("درخواست شارژ ثبت شد؛ پس از تایید ادمین به کیف پول اضافه می‌شود");
      setAmount("");
      setReceipt(null);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveSheba = async () => {
    setError("");
    try {
      await api.patch("/api/users/me", { sheba });
      flash("شبا ذخیره شد");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const requestSettlement = async () => {
    setError("");
    setOk("");
    try {
      await api.post("/api/wallet/settlements", { amount: Number(settleAmount) });
      flash("درخواست تسویه ثبت شد و به ادمین ارجاع شد");
      setSettleAmount("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-xl font-black">
        <Icon name="wallet" size={22} />
        {isEarner ? "کیف پول و تسویه" : "کیف پول من"}
      </h1>

      {/* موجودی */}
      <div className="card space-y-1 p-5 text-center">
        <div className="text-xs text-muted">{isEarner ? "موجودی قابل تسویه" : "موجودی کیف پول"}</div>
        <div className="text-3xl font-black text-success">{money(w.balance)}</div>
        {w.hasPendingSettlement && (
          <div className="badge mx-auto mt-2 bg-warn/10 text-warn">
            درخواست تسویه {money(w.pendingSettlementAmount)} در انتظار بررسی
          </div>
        )}
      </div>

      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* شارژ کیف پول - فقط غیر درآمدی‌ها (مشتری/ادمین/پشتیبان) */}
      {!isEarner && (
        <div className="card space-y-3 p-5">
          <h2 className="text-sm font-bold">شارژ کیف پول (کارت‌به‌کارت)</h2>
          <div className="rounded-xl border border-brand/40 bg-accent/5 p-3 text-sm">
            <div className="mb-1 text-xs text-muted">واریز کنید به کارت:</div>
            <AdminCard />
          </div>
          <input
            className="input"
            dir="ltr"
            inputMode="numeric"
            placeholder="مبلغ شارژ (تومان)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <label className="btn-ghost w-full cursor-pointer">
            📎 {receipt ? receipt.name : "آپلود رسید واریز"}
            <input
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            />
          </label>
          <button className="btn-primary w-full" disabled={busy} onClick={submitCharge}>
            ثبت درخواست شارژ
          </button>

          {charges.length > 0 && (
            <div className="mt-2 divide-y divide-line border-t border-line pt-2">
              <div className="pb-2 text-xs font-bold text-muted">درخواست‌های شارژ من</div>
              {charges.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{money(c.amount)}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted">{faDate(c.createdAt)}</span>
                    <StatusBadge status={c.status === "approved" ? "active" : c.status === "rejected" ? "rejected" : "pending"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* تسویه - فقط اپراتور/موسسه */}
      {isEarner && (
        <>
          <div className="card space-y-3 p-5">
            <h2 className="text-sm font-bold">شماره شبا برای دریافت تسویه</h2>
            <input
              className="input"
              dir="ltr"
              placeholder="IR__________________________"
              value={sheba}
              onChange={(e) => setSheba(e.target.value)}
            />
            <button className="btn-ghost w-full" onClick={saveSheba}>ذخیره شبا</button>
            {w.sheba && <p className="text-xs text-success">شبای ثبت‌شده: {w.sheba}</p>}
          </div>

          <div className="card space-y-3 p-5">
            <h2 className="text-sm font-bold">درخواست تسویه به شبا</h2>
            <input
              className="input"
              dir="ltr"
              inputMode="numeric"
              placeholder="مبلغ به تومان"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
            />
            <button
              className="btn-primary w-full"
              disabled={!settleAmount || Number(settleAmount) <= 0 || w.hasPendingSettlement}
              onClick={requestSettlement}
            >
              ثبت درخواست تسویه
            </button>
          </div>
        </>
      )}

      {/* تاریخچه تراکنش‌ها */}
      <div className="card">
        <h2 className="border-b border-line p-4 text-sm font-bold">تاریخچه تراکنش‌ها</h2>
        {w.transactions.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">تراکنشی ثبت نشده</p>
        ) : (
          <div className="divide-y divide-line">
            {w.transactions.map((t) => {
              const negative = t.kind === "wallet_payment" || t.kind === "settlement";
              return (
                <div key={t.id} className="flex items-center justify-between p-4 text-sm">
                  <div>
                    <div className="font-bold">{WALLET_KIND_FA[t.kind] ?? t.kind}</div>
                    <div className="text-xs text-muted">{t.description}</div>
                    <div className="text-[11px] text-muted">
                      {faDate(t.createdAt)}
                      {t.orderId && <> · سفارش #{t.orderId}</>}
                    </div>
                  </div>
                  <span className={`font-bold ${negative ? "text-danger" : "text-success"}`}>
                    {negative ? "−" : "+"}
                    {money(t.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminCard() {
  const [card, setCard] = useState("...");
  const [holder, setHolder] = useState("");
  useEffect(() => {
    api
      .get<Record<string, { value: string }>>("/api/settings")
      .then((s) => {
        setCard(s.admin_card_number?.value || "تنظیم نشده");
        setHolder(s.admin_card_holder?.value || "");
      })
      .catch(() => {});
  }, []);
  return (
    <div>
      <div className="font-black tracking-wider" dir="ltr">{card}</div>
      {holder && <div className="mt-1 text-xs text-muted">به نام: {holder}</div>}
    </div>
  );
}
