"use client";

import { useEffect, useState } from "react";
import { api, fileUrl } from "@/lib/api";
import {
  Alert,
  Spinner,
  StatusBadge,
  ErrorState,
} from "@/components/ui";
import {
  faDate,
  formatThousands,
  money,
  numericDigits,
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
      .then((info) => {
        setW(info);
        setSheba((current) => current || info.sheba || "");
      })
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
    const amountValue = Number(numericDigits(amount));
    if (!amountValue || amountValue <= 0) return setError("مبلغ را وارد کنید");
    setBusy(true);
    try {
      const form = new FormData();
      form.append("amount", String(amountValue));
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
        amount: Number(numericDigits(settleAmount)),
      });
      flash("درخواست تسویه ثبت شد و به ادمین ارجاع شد");
      setSettleAmount("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="wallet-page grid items-start gap-5 lg:grid-cols-2">
      <div className="wallet-page-heading lg:col-span-2">
        <div>
          <h1 className="page-title">{isEarner ? "کیف پول و تسویه" : "کیف پول"}</h1>
          <p className="mt-1 text-sm text-muted">
            {isEarner
              ? "درآمد کارها و وضعیت تسویه حسابتان را مدیریت کنید."
              : "موجودی، درخواست‌های شارژ و پرداخت‌هایتان را پیگیری کنید."}
          </p>
        </div>
        <span className="wallet-heading-icon" aria-hidden="true">
          <Icon name="wallet" size={22} />
        </span>
      </div>
      {/* موجودی */}
      <section className="wallet-balance-card card lg:col-span-2" aria-label="موجودی کیف پول">
        <div className="wallet-balance-top">
          <div className="wallet-balance-label">
            <span className="wallet-balance-icon"><Icon name="wallet" size={21} /></span>
            <div>
              <div className="text-sm font-semibold">
                {isEarner ? "موجودی قابل تسویه" : "موجودی کیف پول"}
              </div>
              <div className="mt-1 text-xs text-muted">
                {isEarner
                  ? "درآمد ثبت‌شده از کارهای تکمیل‌شده"
                  : "موجود برای پرداخت و ثبت سفارش"}
              </div>
            </div>
          </div>
          <span className="wallet-balance-state"><span /> فعال</span>
        </div>
        <div className="wallet-balance-amount">
          <strong>{money(w.balance)}</strong><span>تومان</span>
        </div>
        <div className="wallet-balance-footer">
          <span><Icon name="lock" size={14} /> موجودی امن حساب شما</span>
          {isEarner && <span>درخواست تسویه از بخش زیر ثبت می‌شود</span>}
        </div>
      </section>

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

      {/* مسیر شارژ برای مشتری */}
      {!isEarner && (
        <>
          <section className="wallet-charge-form card space-y-4 p-5 lg:col-span-2">
            <div className="wallet-section-heading">
              <span className="wallet-action-icon"><Icon name="plus" size={17} /></span>
              <div>
                <h2 className="text-sm font-bold">شارژ کیف پول</h2>
                <p className="mt-1 text-xs leading-6 text-muted">
                  کارت مقصد را انتخاب کنید، واریز را انجام دهید و مبلغ و رسید را ثبت کنید.
                </p>
              </div>
            </div>
            <div className="wallet-charge-form-grid">
              <div className="wallet-charge-destination">
                <DepositCardPicker />
              </div>
              <div className="wallet-charge-fields">
                <label className="field">
                  <span className="label">مبلغ واریزی (تومان)</span>
                  <input
                    className="input"
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="مثلاً 500,000"
                    value={amount}
                    onChange={(e) => setAmount(formatThousands(e.target.value))}
                  />
                </label>
                <label className="wallet-receipt-picker btn-ghost w-full cursor-pointer">
                  <Icon name="upload" size={17} />
                  <span className="min-w-0 truncate">
                    {receipt ? receipt.name : "انتخاب تصویر رسید واریز"}
                  </span>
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
                  <Icon name="check" size={16} />
                  {busy ? "در حال ثبت..." : "ثبت درخواست شارژ"}
                </button>
                <p className="wallet-charge-notice">
                  پس از بررسی رسید توسط مدیر، مبلغ به موجودی کیف پول اضافه می‌شود.
                </p>
              </div>
            </div>
          </section>

          <section className="wallet-charge-requests card !p-0 lg:col-span-2">
            <div className="wallet-history-heading">
              <div>
                <h2 className="text-sm font-bold">درخواست‌های شارژ</h2>
                <p className="mt-1 text-xs text-muted">
                  وضعیت بررسی و پیام مدیر را از همین‌جا ببینید.
                </p>
              </div>
              <span className="wallet-history-count">
                {charges.length.toLocaleString("fa-IR")}
              </span>
            </div>
            {charges.length === 0 ? (
              <div className="wallet-empty-state">
                <span><Icon name="card" size={20} /></span>
                <strong>هنوز درخواستی ثبت نکرده‌اید</strong>
                <p>پس از ثبت رسید، وضعیت آن در این بخش نمایش داده می‌شود.</p>
              </div>
            ) : (
              <div className="wallet-charge-list divide-y divide-line">
                {charges.map((c) => (
                  <div key={c.id} className="wallet-charge-request">
                    <div className="wallet-charge-request-main">
                      <div>
                        <strong className={c.status === "cancelled" ? "line-through opacity-60" : ""}>
                          {money(c.amount)}
                        </strong>
                        <span className="text-xs text-muted">{faDate(c.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          status={
                            c.status === "approved" ? "active"
                              : c.status === "rejected" ? "rejected"
                                : c.status === "cancelled" ? "charge_cancelled"
                                  : "pending"
                          }
                        />
                        {c.status === "pending" && (
                          <button
                            type="button"
                            className="btn-ghost !px-2 !py-1 text-[11px] text-danger"
                            title="ابطال این درخواست"
                            onClick={() => cancelCharge(c.id)}
                          >
                            ابطال
                          </button>
                        )}
                      </div>
                    </div>
                    {c.amountEdited && (
                      <p className="wallet-charge-adjustment">
                        مبلغ نهایی: <b>{money(c.amount)}</b>
                        {" · "}
                        مبلغ اعلام‌شده: {money(c.declaredAmount)}
                      </p>
                    )}
                    {c.reviewNote && (c.status === "approved" || c.status === "rejected") && (
                      <div className={"wallet-review-note " + (c.status === "rejected" ? "is-rejected" : "is-approved")}>
                        <Icon name={c.status === "rejected" ? "info" : "check"} size={15} />
                        <span>
                          <b>{c.status === "rejected" ? "دلیل رد:" : "پیام مدیر:"}</b> {c.reviewNote}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* تسویه - فقط اپراتور/موسسه */}
      {isEarner && (
        <section className="wallet-operator-settlement card lg:col-span-2">
          <div className="wallet-section-heading">
            <span className="wallet-action-icon"><Icon name="send" size={17} /></span>
            <div>
              <h2 className="text-sm font-bold">دریافت درآمد</h2>
              <p className="mt-1 text-xs leading-6 text-muted">
                حساب بانکی مقصد را ثبت کنید و برای برداشت، درخواست تسویه بفرستید.
              </p>
            </div>
          </div>
          <div className="wallet-operator-settlement-grid">
            <div className="wallet-bank-form">
              <div className="wallet-subsection-heading">
                <span>۱</span>
                <div>
                  <strong>حساب مقصد</strong>
                  <p>شماره شبای متعلق به خودتان را وارد کنید.</p>
                </div>
              </div>
              <label className="field">
                <span className="label">شماره شبا</span>
                <input
                  className="input"
                  dir="ltr"
                  aria-label="شماره شبا"
                  placeholder="IR__________________________"
                  value={sheba}
                  onChange={(e) => setSheba(e.target.value)}
                />
              </label>
              <button className="btn-ghost w-full" onClick={saveSheba}>
                <Icon name="check" size={16} />
                ذخیره شماره شبا
              </button>
              {w.sheba && (
                <p className="wallet-saved-account">
                  <Icon name="lock" size={14} />
                  شبای ثبت‌شده: <b dir="ltr">{w.sheba}</b>
                </p>
              )}
            </div>

            <div className="wallet-settlement-form">
              <div className="wallet-subsection-heading">
                <span>۲</span>
                <div>
                  <strong>درخواست تسویه</strong>
                  <p>مبلغ دلخواه را تا سقف موجودی قابل تسویه وارد کنید.</p>
                </div>
              </div>
              {w.hasPendingSettlement && (
                <div className="wallet-settlement-pending">
                  <Icon name="clock" size={16} />
                  <span>درخواست {money(w.pendingSettlementAmount)} در حال بررسی است.</span>
                </div>
              )}
              <label className="field">
                <span className="label">مبلغ تسویه (تومان)</span>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  aria-label="مبلغ تسویه به تومان"
                  placeholder="مثلاً 1,000,000"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(formatThousands(e.target.value))}
                />
              </label>
              <button
                className="btn-primary w-full"
                disabled={
                  !settleAmount ||
                  Number(numericDigits(settleAmount)) <= 0 ||
                  w.hasPendingSettlement
                }
                onClick={requestSettlement}
              >
                <Icon name="send" size={16} />
                ثبت درخواست تسویه
              </button>
            </div>
          </div>
        </section>
      )}

      {/* تاریخچه تراکنش‌ها */}
      <div className="wallet-transactions card !p-0 lg:col-span-2">
        <h2 className="flex items-center gap-2 border-b border-line p-4 text-sm font-bold">
          <Icon name="clock" size={17} className="text-muted" />
          گردش حساب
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
                  className="wallet-transaction-row flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="wallet-transaction-icon">
                      <Icon name={negative ? "arrow" : "plus"} size={16} />
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold">
                        {WALLET_KIND_FA[t.kind] ?? t.kind}
                      </div>
                      <div className="truncate text-xs text-muted">{t.description}</div>
                      <div className="mt-1 text-[11px] text-muted">
                        {faDate(t.createdAt)}
                        {t.orderId && <> · سفارش #{t.orderId}</>}
                      </div>
                    </div>
                  </div>
                  <span
                    className={"wallet-transaction-amount font-bold " + (negative ? "is-negative" : "is-positive")}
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
