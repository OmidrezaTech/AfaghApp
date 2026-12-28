"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { validSettlementAmount } from "@/lib/actionPresentation";
import { Alert, Spinner, StatusBadge, ErrorState } from "@/components/ui";
import {
  faDate,
  formatThousands,
  money,
  numericDigits,
  WALLET_KIND_FA,
  type WalletCharge,
  type WalletInfo,
} from "@/lib/types";
import { useAuth } from "@/lib/store";
import Icon from "@/components/Icon";
import PageHeading from "@/components/PageHeading";

/** کیف پول: مشتری (شارژ از کارت‌به‌کارت) و اپراتور/موسسه (درآمد + تسویه به شبا) */
export default function WalletView() {
  const { user } = useAuth();
  const [w, setW] = useState<WalletInfo | null>(null);
  const [charges, setCharges] = useState<WalletCharge[]>([]);
  const [settleAmount, setSettleAmount] = useState("");
  const [sheba, setSheba] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [loadError, setLoadError] = useState("");
  const [settling, setSettling] = useState(false);
  const settlementInFlight = useRef(false);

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

  const cancelCharge = async (id: number) => {
    if (
      !confirm(
        "این درخواست شارژ باطل شود؟ می‌توانید درخواست درست را دوباره ثبت کنید.",
      )
    )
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
    const amount = Number(numericDigits(settleAmount));
    if (settlementInFlight.current || w.hasPendingSettlement) return;
    if (!validSettlementAmount(amount, w.balance)) {
      setError("مبلغ تسویه باید مثبت و در محدوده موجودی قابل تسویه باشد.");
      return;
    }
    settlementInFlight.current = true;
    setSettling(true);
    setError("");
    setOk("");
    try {
      await api.post("/api/wallet/settlements", { amount });
      flash("درخواست تسویه ثبت شد و برای بررسی ارسال شد");
      setSettleAmount("");
      // The request was acknowledged; keep the action locked while the wallet refreshes.
      setW((current) => current ? { ...current, hasPendingSettlement: true, pendingSettlementAmount: amount } : current);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      settlementInFlight.current = false;
      setSettling(false);
    }
  };

  return (
    <div
      className={`wallet-page ${!isEarner ? "has-floating-action" : ""} grid items-start gap-5 lg:grid-cols-2`}
    >
      <PageHeading icon="wallet" className="lg:col-span-2">
        {isEarner ? "کیف پول و تسویه" : "کیف پول"}
      </PageHeading>
      {/* موجودی */}
      <section
        className="wallet-balance-card card lg:col-span-2"
        aria-label="موجودی کیف پول"
      >
        <div className="wallet-balance-top">
          <div className="wallet-balance-label">
            <span className="wallet-balance-icon">
              <Icon name="wallet" size={21} />
            </span>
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
          <span className="wallet-balance-state">
            <span /> موجودی ثبت‌شده
          </span>
        </div>
        <div className="wallet-balance-amount">
          <strong>{w.balance.toLocaleString("fa-IR")}</strong>
          <span>تومان</span>
        </div>
        <div className="wallet-balance-footer">
          <span>
            <Icon name="lock" size={14} /> مبلغ بر اساس اطلاعات کیف پول
          </span>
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
          <Link href="/app/wallet/charge" className="workspace-floating-action">
            <Icon name="plus" size={21} />
            شارژ کیف پول
          </Link>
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
                <span>
                  <Icon name="card" size={20} />
                </span>
                <strong>هنوز درخواستی ثبت نکرده‌اید</strong>
                <p>پس از ثبت رسید، وضعیت آن در این بخش نمایش داده می‌شود.</p>
              </div>
            ) : (
              <div className="wallet-charge-list divide-y divide-line">
                {charges.map((c) => (
                  <div key={c.id} className="wallet-charge-request">
                    <div className="wallet-charge-request-main">
                      <div>
                        <strong
                          className={
                            c.status === "cancelled"
                              ? "line-through opacity-60"
                              : ""
                          }
                        >
                          {money(c.amount)}
                        </strong>
                        <span className="text-xs text-muted">
                          {faDate(c.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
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
                        {c.status === "pending" && (
                          <button
                            type="button"
                            className="btn-ghost !px-2 !py-1 text-[13px] text-danger"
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
                    {c.reviewNote &&
                      (c.status === "approved" || c.status === "rejected") && (
                        <div
                          className={
                            "wallet-review-note " +
                            (c.status === "rejected"
                              ? "is-rejected"
                              : "is-approved")
                          }
                        >
                          <Icon
                            name={c.status === "rejected" ? "info" : "check"}
                            size={15}
                          />
                          <span>
                            <b>
                              {c.status === "rejected"
                                ? "دلیل رد:"
                                : "پیام مدیر:"}
                            </b>{" "}
                            {c.reviewNote}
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
            <span className="wallet-action-icon">
              <Icon name="send" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-bold">دریافت درآمد</h2>
              <p className="mt-1 text-xs leading-6 text-muted">
                حساب بانکی مقصد را ثبت کنید و برای برداشت، درخواست تسویه
                بفرستید.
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
                  <span>
                    درخواست {money(w.pendingSettlementAmount)} در حال بررسی است.
                  </span>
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
                  onChange={(e) =>
                    setSettleAmount(formatThousands(e.target.value))
                  }
                />
              </label>
              <button
                className="btn-primary w-full"
                disabled={
                  !validSettlementAmount(Number(numericDigits(settleAmount)), w.balance) ||
                  w.hasPendingSettlement || settling
                }
                aria-busy={settling}
                onClick={requestSettlement}
              >
                <Icon name="send" size={16} />
                {settling ? "در حال ثبت درخواست..." : "ثبت درخواست تسویه"}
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
                      <div className="truncate text-xs text-muted">
                        {t.description}
                      </div>
                      <div className="mt-1 text-[13px] text-muted">
                        {faDate(t.createdAt)}
                        {t.orderId && <> · سفارش #{t.orderId}</>}
                      </div>
                    </div>
                  </div>
                  <span
                    className={
                      "wallet-transaction-amount font-bold " +
                      (negative ? "is-negative" : "is-positive")
                    }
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
