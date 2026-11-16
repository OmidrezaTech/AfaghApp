"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import {
  formatThousands,
  money,
  numericDigits,
  type DepositCard,
} from "@/lib/types";
import Icon from "@/components/Icon";
import PageHeading from "@/components/PageHeading";
import { Alert, Empty, ErrorState, Spinner } from "@/components/ui";
import { useWorkspaceHeader } from "@/components/WorkspaceHeader";

/** Card-to-card charging uses the existing receipt/review contract. */
export default function WalletTopUp() {
  const user = useAuth((state) => state.user);
  const [step, setStep] = useState<"amount" | "receipt" | "submitted">(
    "amount",
  );
  const backToAmount = useCallback(() => {
    setStep("amount");
  }, []);
  useWorkspaceHeader({
    title: "شارژ کیف پول",
    backHref: "/app/wallet",
    backLabel: step === "receipt" ? "بازگشت به مبلغ شارژ" : "بازگشت به کیف پول",
    onBack: step === "receipt" ? backToAmount : undefined,
  });
  const [amount, setAmount] = useState("");
  const [cards, setCards] = useState<DepositCard[] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chargeId, setChargeId] = useState<number | null>(null);
  const sending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const load = () => {
    setLoadError("");
    setCards(null);
    api
      .get<DepositCard[]>("/api/deposit-cards")
      .then((list) => {
        setCards(list);
        setPicked(list[0]?.id ?? null);
      })
      .catch((event) => {
        setLoadError(event.message);
        setCards([]);
      });
  };
  useEffect(() => {
    if (user?.role === "customer") load();
  }, [user?.id, user?.role]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (step !== "amount") heading.current?.focus();
  }, [step]);
  if (!user) return <Spinner />;
  if (user.role !== "customer")
    return (
      <Empty
        title="شارژ کیف پول مخصوص حساب مشتری است"
        text="از بخش کیف پول حساب خود استفاده کنید."
        action={
          <Link href="/operator/wallet" className="btn-primary">
            بازگشت به کیف پول
          </Link>
        }
      />
    );

  const value = Number(numericDigits(amount));
  const active = cards?.find((card) => card.id === picked);
  const continueToReceipt = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!Number.isSafeInteger(value) || value <= 0) {
      setError("مبلغ شارژ را به تومان و بیشتر از صفر وارد کنید.");
      amountField.current?.focus();
      return;
    }
    setStep("receipt");
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setError("");
    if (!active) {
      setError("کارت واریز در دسترس نیست. دوباره تلاش کنید.");
      return;
    }
    if (!receipt) {
      setError("تصویر رسید واریز را انتخاب کنید");
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("amount", String(value));
      form.append("file", receipt);
      const result = await api.postForm<{ chargeId: number }>(
        "/api/wallet/charges",
        form,
      );
      setChargeId(result.chargeId);
      setStep("submitted");
      setReceipt(null);
      window.dispatchEvent(new CustomEvent("afagh:wallet:changed"));
    } catch (event: unknown) {
      setError(
        event instanceof Error
          ? event.message
          : "رسید ثبت نشد. دوباره تلاش کنید.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const copyCard = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(active.cardNumber);
      setCopied(true);
    } catch {
      setError("کپی انجام نشد؛ می‌توانید شماره کارت را انتخاب و کپی کنید.");
    }
  };

  return (
    <div className="wallet-topup-page">
      <PageHeading icon="wallet">شارژ کیف پول</PageHeading>
      <ol className="topup-progress" aria-label="مراحل شارژ کیف پول">
        <li aria-current={step === "amount" ? "step" : undefined}>
          <span>۱</span>مبلغ شارژ
        </li>
        <li aria-current={step === "receipt" ? "step" : undefined}>
          <span>۲</span>واریز و ثبت رسید
        </li>
        <li aria-current={step === "submitted" ? "step" : undefined}>
          <span>۳</span>بررسی شارژ
        </li>
      </ol>
      <section className="topup-card">
        {step === "amount" && (
          <form onSubmit={continueToReceipt} className="topup-amount-form">
            <span className="topup-section-icon">
              <Icon name="plus" size={28} />
            </span>
            <h2>چقدر به کیف پول اضافه کنیم؟</h2>
            <label className="field">
              <span className="label">مبلغ شارژ (تومان)</span>
              <input
                ref={amountField}
                className="input topup-amount-input"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                placeholder="مثلاً 500,000"
                value={amount}
                onChange={(event) => {
                  setAmount(formatThousands(event.target.value));
                  setReceipt(null);
                  setError("");
                }}
              />
            </label>
            <div
              className="topup-presets"
              role="group"
              aria-label="مبلغ‌های پیشنهادی"
            >
              {[100000, 250000, 500000, 1000000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={value === preset}
                  onClick={() => {
                    setAmount(formatThousands(String(preset)));
                    setReceipt(null);
                    setError("");
                  }}
                >
                  {preset.toLocaleString("fa-IR")}
                  <small>تومان</small>
                </button>
              ))}
            </div>
            {error && <Alert>{error}</Alert>}
            <button type="submit" className="btn-primary topup-continue">
              ادامه و نمایش کارت واریز
              <Icon name="arrow" size={17} />
            </button>
            <p className="topup-note">
              <Icon name="info" size={16} />
              شارژ با کارت‌به‌کارت و ثبت رسید انجام می‌شود.
            </p>
          </form>
        )}
        {step === "receipt" && (
          <form onSubmit={submit} className="topup-receipt-form">
            <h2 ref={heading} tabIndex={-1}>
              واریز و ثبت رسید
            </h2>
            <div className="topup-summary">
              <span>
                مبلغ شارژ
                <strong>
                  {value.toLocaleString("fa-IR")} <small>تومان</small>
                </strong>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setStep("amount");
                  setError("");
                  requestAnimationFrame(() => amountField.current?.focus());
                }}
              >
                <Icon name="pencil" size={16} />
                تغییر مبلغ
              </button>
            </div>
            {cards === null ? (
              <Spinner label="در حال دریافت کارت‌های واریز..." />
            ) : loadError ? (
              <ErrorState message={loadError} onRetry={load} />
            ) : !cards.length ? (
              <Empty
                icon="card"
                title="کارت واریز فعال نیست"
                text="برای شارژ حساب با پشتیبانی در تماس باشید."
                action={
                  <Link href="/support-center" className="btn-ghost">
                    پشتیبانی
                  </Link>
                }
              />
            ) : (
              <>
                <p className="topup-instruction">
                  مبلغ بالا را به کارت زیر واریز کنید؛ سپس رسید را بفرستید.
                </p>
                {cards.length > 1 && (
                  <div
                    className="topup-card-options"
                    role="group"
                    aria-label="کارت واریز"
                  >
                    {cards.map((card) => (
                      <button
                        type="button"
                        key={card.id}
                        disabled={busy}
                        aria-pressed={picked === card.id}
                        onClick={() => {
                          setPicked(card.id);
                          setCopied(false);
                        }}
                      >
                        {card.title}
                      </button>
                    ))}
                  </div>
                )}
                {active && (
                  <div className="topup-bank-card">
                    <div>
                      <Icon name="card" size={24} />
                      <span>{active.bankName || active.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyCard()}
                      aria-label="کپی شماره کارت"
                    >
                      <strong dir="ltr">
                        {active.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 ")}
                      </strong>
                      <Icon name={copied ? "check" : "copy"} size={20} />
                    </button>
                    <span>به نام {active.holder}</span>
                    {copied && <small role="status">شماره کارت کپی شد</small>}
                    {active.note && <p>{active.note}</p>}
                  </div>
                )}
                <label className="topup-receipt-picker">
                  <Icon name="upload" size={26} />
                  <strong>
                    {receipt ? receipt.name : "انتخاب تصویر رسید واریز"}
                  </strong>
                  <small>تصویر یا PDF رسید کارت‌به‌کارت</small>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    disabled={busy}
                    aria-label="انتخاب رسید واریز"
                    onChange={(event) => {
                      if (event.target.files?.[0])
                        setReceipt(event.target.files[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                {receipt && (
                  <button
                    type="button"
                    className="topup-remove-receipt"
                    disabled={busy}
                    onClick={() => setReceipt(null)}
                  >
                    <Icon name="x" size={15} />
                    حذف رسید انتخاب‌شده
                  </button>
                )}
                {error && <Alert>{error}</Alert>}
                <button
                  type="submit"
                  className="btn-primary topup-continue"
                  disabled={busy}
                >
                  <Icon name={busy ? "clock" : "check"} size={18} />
                  {busy ? "در حال ثبت رسید..." : "ثبت درخواست شارژ"}
                </button>
                <p className="topup-note">
                  <Icon name="clock" size={16} />
                  پس از بررسی و تأیید رسید توسط مدیر، موجودی حساب افزایش
                  می‌یابد.
                </p>
              </>
            )}
          </form>
        )}
        {step === "submitted" && (
          <div className="topup-result" role="status">
            <span>
              <Icon name="clock" size={34} />
            </span>
            <h2 ref={heading} tabIndex={-1}>
              رسید شما ثبت شد
            </h2>
            <strong>{money(value)}</strong>
            <p>
              درخواست شارژ در انتظار بررسی مدیر است. نتیجه در کیف پول نمایش داده
              می‌شود.
            </p>
            {chargeId && (
              <small>شمارهٔ پیگیری: {chargeId.toLocaleString("fa-IR")}</small>
            )}
            <Link href="/app/wallet" className="btn-primary">
              مشاهدهٔ وضعیت در کیف پول
              <Icon name="arrow" size={17} />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
