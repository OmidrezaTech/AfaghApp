"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import {
  Alert,
  Empty,
  Spinner,
  StatusBadge,
  PageHeader,
  ErrorState,
} from "@/components/ui";
import {
  faDate,
  money,
  WALLET_KIND_FA,
  type DepositCard,
  type WalletCharge,
  type WalletInfo,
} from "@/lib/types";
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
  const [loadError, setLoadError] = useState("");

  const isEarner =
    user?.role === "operator" || user?.role === "institute_manager";

  const load = () => {
    setLoadError("");
    api
      .get<WalletInfo>("/api/wallet")
      .then(setW)
      .catch((e) => setLoadError(e.message));
    if (!isEarner) {
      api
        .get<WalletCharge[]>("/api/wallet/charges")
        .then(setCharges)
        .catch((e) => {
          setError(e.message);
          setCharges([]);
        });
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

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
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

  const cancelCharge = async (id: number) => {
    if (!confirm("این درخواست شارژ باطل شود؟ می‌توانید درخواست درست را دوباره ثبت کنید."))
      return;
    setError("");
    try {
      await api.del(`/api/wallet/charges/${id}`);
      flash("درخواست شارژ باطل شد");
      load();
    } catch (e: any) {
      setError(e.message);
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
      await api.post("/api/wallet/settlements", {
        amount: Number(settleAmount),
      });
      flash("درخواست تسویه ثبت شد و به ادمین ارجاع شد");
      setSettleAmount("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <PageHeader
          title={isEarner ? "کیف پول و تسویه" : "کیف پول"}
          description="موجودی، پرداخت‌ها و تاریخچه تراکنش‌های خود را در یک جا ببینید."
        />
      </div>
      {/* موجودی */}
      <div className="card space-y-2 !p-6 lg:col-span-2">
        <div className="text-xs text-muted">
          {isEarner ? "موجودی قابل تسویه" : "موجودی کیف پول"}
        </div>
        <div className="text-3xl font-semibold text-ink">
          {money(w.balance)}
        </div>
        {w.hasPendingSettlement && (
          <div className="badge mx-auto mt-2 bg-warn/10 text-warn">
            درخواست تسویه {money(w.pendingSettlementAmount)} در انتظار بررسی
          </div>
        )}
      </div>

      {error && (
        <div className="lg:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      {ok && (
        <div className="lg:col-span-2">
          <Alert tone="success">{ok}</Alert>
        </div>
      )}

      {/* شارژ کیف پول - فقط غیر درآمدی‌ها (مشتری/ادمین/پشتیبان) */}
      {!isEarner && (
        <div className="card space-y-3 p-5">
          <h2 className="text-sm font-bold">شارژ کیف پول (کارت‌به‌کارت)</h2>
          <DepositCardPicker />
          <label className="field">
            <span className="label">مبلغ شارژ (تومان)</span>
            <input
              className="input"
              dir="ltr"
              inputMode="numeric"
              placeholder="مثلاً 500000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="btn-ghost w-full cursor-pointer">
            {receipt ? receipt.name : "آپلود رسید واریز"}
            <input
              type="file"
              accept="image/*,.pdf"
              className="sr-only"
              onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            className="btn-primary w-full"
            disabled={busy}
            onClick={submitCharge}
          >
            ثبت درخواست شارژ
          </button>

          {charges.length > 0 && (
            <div className="mt-2 divide-y divide-line border-t border-line pt-2">
              <div className="pb-2 text-xs font-bold text-muted">
                درخواست‌های شارژ من
              </div>
              {charges.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className={c.status === "cancelled" ? "line-through opacity-60" : ""}>
                    {money(c.amount)}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted">
                      {faDate(c.createdAt)}
                    </span>
                    <StatusBadge
                      status={
                        c.status === "approved"
                          ? "active"
                          : c.status === "rejected"
                            ? "rejected"
                            : c.status === "cancelled"
                              ? "charge_cancelled"
                              : "pending"
                      }
                    />
                    {/* درخواست اشتباه را می‌توان خود کاربر پیش از بررسی مالک باطل کند */}
                    {c.status === "pending" && (
                      <button
                        type="button"
                        className="btn-ghost !px-2 !py-0.5 text-[11px] text-danger"
                        title="ابطال این درخواست"
                        onClick={() => cancelCharge(c.id)}
                      >
                        ابطال
                      </button>
                    )}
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
              aria-label="شماره شبا"
              placeholder="IR__________________________"
              value={sheba}
              onChange={(e) => setSheba(e.target.value)}
            />
            <button className="btn-ghost w-full" onClick={saveSheba}>
              ذخیره شبا
            </button>
            {w.sheba && (
              <p className="text-xs text-success">شبای ثبت‌شده: {w.sheba}</p>
            )}
          </div>

          <div className="card space-y-3 p-5">
            <h2 className="text-sm font-bold">درخواست تسویه به شبا</h2>
            <input
              className="input"
              dir="ltr"
              inputMode="numeric"
              aria-label="مبلغ تسویه به تومان"
              placeholder="مبلغ به تومان"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
            />
            <button
              className="btn-primary w-full"
              disabled={
                !settleAmount ||
                Number(settleAmount) <= 0 ||
                w.hasPendingSettlement
              }
              onClick={requestSettlement}
            >
              ثبت درخواست تسویه
            </button>
          </div>
        </>
      )}

      {/* تاریخچه تراکنش‌ها */}
      <div className="card !p-0 lg:col-span-2">
        <h2 className="border-b border-line p-4 text-sm font-bold">
          تاریخچه تراکنش‌ها
        </h2>
        {w.transactions.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">تراکنشی ثبت نشده</p>
        ) : (
          <div className="divide-y divide-line">
            {w.transactions.map((t) => {
              const negative =
                t.kind === "wallet_payment" || t.kind === "settlement";
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm"
                >
                  <div>
                    <div className="font-bold">
                      {WALLET_KIND_FA[t.kind] ?? t.kind}
                    </div>
                    <div className="text-xs text-muted">{t.description}</div>
                    <div className="text-[11px] text-muted">
                      {faDate(t.createdAt)}
                      {t.orderId && <> · سفارش #{t.orderId}</>}
                    </div>
                  </div>
                  <span
                    className={`font-bold ${negative ? "text-danger" : "text-success"}`}
                  >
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

/**
 * انتخاب کارت واریز — چند کارت فعال نمایش داده می‌شود تا اگر یکی به مشکل
 * بخورد، کاربر بتواند روی کارت دیگری واریز کند.
 */
function DepositCardPicker() {
  const [cards, setCards] = useState<DepositCard[] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .get<DepositCard[]>("/api/deposit-cards")
      .then((list) => {
        setCards(list);
        setPicked(list[0]?.id ?? null);
      })
      .catch(() => setCards([]));
  }, []);

  if (cards === null) return <div className="h-24 animate-pulse rounded-xl bg-panel2/50" />;

  if (cards.length === 0) {
    return (
      <Alert tone="warn">
        در حال حاضر کارتی برای واریز فعال نیست؛ لطفاً با پشتیبانی تماس بگیرید.
      </Alert>
    );
  }

  const active = cards.find((c) => c.id === picked) ?? cards[0];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(active.cardNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted">
        کارت واریز را انتخاب کنید و مبلغ را به همان کارت بفرستید:
      </div>

      {/* انتخاب کارت (اگر بیش از یک کارت فعال باشد) */}
      {cards.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setPicked(c.id)}
              className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                active.id === c.id
                  ? "border-brand bg-accent/10 font-bold text-accent"
                  : "border-line text-muted hover:border-muted"
              }`}
            >
              {c.title}
            </button>
          ))}
        </div>
      )}

      {/* مشخصات کارت انتخاب‌شده */}
      <div className="rounded-xl border border-brand/40 bg-accent/5 p-3">
        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
          <span>{active.title}</span>
          {active.bankName && <span>{active.bankName}</span>}
        </div>

        <button
          type="button"
          onClick={copy}
          className="group flex w-full items-center justify-between gap-2"
          title="کپی شماره کارت"
        >
          <span className="text-base font-semibold tracking-widest" dir="ltr">
            {active.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 ")}
          </span>
          <span className="shrink-0 text-[11px] text-accent">
            {copied ? "کپی شد ✓" : "کپی"}
          </span>
        </button>

        <div className="mt-1 text-xs text-muted">به نام: {active.holder}</div>
        {active.sheba && (
          <div className="mt-0.5 text-[11px] text-muted" dir="ltr">
            شبا: {active.sheba}
          </div>
        )}
        {active.note && (
          <p className="mt-2 rounded-md bg-warn/10 p-2 text-[11px] leading-5 text-warn">
            {active.note}
          </p>
        )}
      </div>
    </div>
  );
}
