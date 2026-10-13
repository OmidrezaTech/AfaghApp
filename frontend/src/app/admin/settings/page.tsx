"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";

interface Row {
  key: string;
  value: string;
  label: string;
  /** تنظیمات حساس — مقدار واقعی هرگز به مرورگر نمی‌آید */
  isSecret?: boolean;
  hasValue?: boolean;
}

/** تنظیمات ملی پیامک — خصوصی‌اند و در بخش عمومی نمایش داده نمی‌شوند */
const MELI_KEYS = [
  "melipayamak_enabled",
  "melipayamak_user",
  "melipayamak_password",
  "melipayamak_api_key",
  "melipayamak_sender",
  "melipayamak_use_otp_method",
  "sms_otp_mode",
  "melipayamak_body_id",
  "melipayamak_pattern_title",
  "sms_otp_pattern",
  "sms_order_notifications",
  "sms_new_job_alert",
];

const ON_VALUES = ["1", "true", "yes", "on", "فعال"];
const onValue = (v?: string) => ON_VALUES.includes((v ?? "").toLowerCase());

/** روش‌های ارسال کد ورود */
const OTP_MODES: { key: string; label: string; hint: string }[] = [
  {
    key: "text",
    label: "متن آزاد",
    hint: "متن پیامک را خودتان می‌نویسید و از خط خودتان ارسال می‌شود.",
  },
  {
    key: "pattern",
    label: "وبسرویس خدماتی (الگو)",
    hint: "متن از الگوی تأییدشده پنل و از خط خدماتی اشتراکی — مناسب کد تایید.",
  },
  {
    key: "otp",
    label: "متد اختصاصی OTP",
    hint: "ارسال کد با متد SendOtp خودِ ملی پیامک.",
  },
];

export default function AdminSettings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  // --- ملی پیامک ---
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [credit, setCredit] = useState<{
    ok: boolean;
    credit?: number | string;
    error?: string;
    message?: string;
  } | null>(null);
  const [numbers, setNumbers] = useState<
    { ok: boolean; error?: string; numbers?: { number: string; sender: string }[] }
  | null>(null);

  const load = useCallback(() => {
    // /all شامل تنظیمات خصوصی است (مثل ملی پیامک) — رمزها به‌صورت خالی می‌آیند
    api
      .get<Record<string, Omit<Row, "key">>>("/api/settings/all")
      .then((data) => {
        const list: Row[] = Object.entries(data).map(([key, v]) => ({
          key,
          value: v.value,
          label: v.label,
          isSecret: v.isSecret,
          hasValue: v.hasValue,
        }));
        setRows(list);
        setDrafts(Object.fromEntries(list.map((r) => [r.key, r.value])));
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  const flash = (msg: string) => {
    setOk(msg);
    setTimeout(() => setOk(""), 2500);
  };

  const save = async (key: string, valueOverride?: string) => {
    setError("");
    setOk("");
    try {
      await api.post("/api/settings", {
        key,
        value: valueOverride ?? drafts[key] ?? "",
      });
      flash("ذخیره شد ✓");
      // وضعیت سرویس پیامک ممکن است تغییر کند
      if (MELI_KEYS.includes(key)) {
        setCredit(null);
        setNumbers(null);
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  /** ذخیره همه فیلدهای ملی پیامک یک‌جا — true یعنی موفق */
  const saveAll = async (): Promise<boolean> => {
    setError("");
    setOk("");
    try {
      for (const key of MELI_KEYS) {
        await api.post("/api/settings", { key, value: drafts[key] ?? "" });
      }
      setCredit(null);
      setNumbers(null);
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    }
  };

  const loadCredit = async () => {
    setError("");
    setBusy(true);
    try {
      setCredit(await api.get("/api/settings/sms/melipayamak/credit"));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const loadNumbers = async () => {
    setError("");
    setBusy(true);
    try {
      setNumbers(await api.get("/api/settings/sms/melipayamak/numbers"));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    const phone = testPhone.trim().replace(/[\s-]/g, "");
    if (!/^09\d{9}$/.test(phone))
      return setError("شماره را به‌صورت ۱۱ رقمی مثل 09121234567 وارد کنید");
    const otpMode = onValue(drafts.melipayamak_use_otp_method);
    const mode =
      OTP_MODES.some((m) => m.key === drafts.sms_otp_mode)
        ? (drafts.sms_otp_mode as string)
        : otpMode
          ? "otp"
          : "text";
    setBusy(true);
    setError("");
    setOk("");
    try {
      // تنظیمات باید اول ذخیره شده باشند تا تست با مقادیر واقعی انجام شود
      if (!(await saveAll())) return;
      const r = await api.post<{ bodyId?: string }>(
        "/api/settings/sms/melipayamak/test",
        { phone, mode },
      );
      flash(
        mode === "pattern"
          ? `پیامک آزمایشی با الگوی ${r?.bodyId ?? ""} ارسال شد ✓`
          : "پیامک آزمایشی ارسال شد ✓",
      );
      setTestPhone("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!rows) return error ? <Alert>{error}</Alert> : <Spinner />;

  const commissionKeys = [
    "operator_commission_percent",
    "institute_commission_percent",
  ];
  const commissions = rows.filter((r) => commissionKeys.includes(r.key));
  const others = rows.filter(
    (r) => !commissionKeys.includes(r.key) && !MELI_KEYS.includes(r.key),
  );

  const isOn = onValue(drafts.melipayamak_enabled);
  // رمز و کلید هرگز از سرور برنمی‌گردند؛ اگر قبلاً ذخیره شده باشند با
  // hasValue می‌فهمیم تا فیلد خالی، مقدار ذخیره‌شده را پاک نکند.
  const passRow = rows.find((r) => r.key === "melipayamak_password");
  const hasPass = !!((drafts.melipayamak_password || "").trim() || passRow?.hasValue);
  const keyRow = rows.find((r) => r.key === "melipayamak_api_key");
  const hasApiKey =
    !!(drafts.melipayamak_api_key || "").trim() || !!keyRow?.hasValue;
  const useOtpMethod = onValue(drafts.melipayamak_use_otp_method);
  const otpMode =
    OTP_MODES.some((m) => m.key === drafts.sms_otp_mode)
      ? (drafts.sms_otp_mode as string)
      : useOtpMethod
        ? "otp"
        : "text";
  const newJobAlert = onValue(drafts.sms_new_job_alert);
  const orderSms = onValue(drafts.sms_order_notifications);
  const hasBodyId = !!(drafts.melipayamak_body_id ?? "").trim();
  const ready =
    !!(drafts.melipayamak_user || "").trim() &&
    (hasPass || hasApiKey) &&
    // الگوی خدماتی از خط اشتراکی می‌رود و شماره فرستنده نمی‌خواهد
    (otpMode === "pattern" || !!(drafts.melipayamak_sender || "").trim());

  return (
    <div className="space-y-4">
      <h1 className="page-title flex items-center gap-2">
        <Icon name="gear" size={22} />
        تنظیمات کلان سیستم
      </h1>
      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      {/* دسترسی سریع به مدیریت کارت‌های واریز */}
      <Link
        href="/admin/deposit-cards"
        className="card flex items-center gap-3 p-4 transition-colors hover:border-brand"
      >
        <Icon name="card" size={20} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold">کارت‌های واریز کیف پول</div>
          <p className="mt-0.5 text-xs leading-5 text-muted">
            افزودن، ویرایش، فعال/غیرفعال و حذف کارت‌هایی که کاربران برای شارژ
            کیف پول استفاده می‌کنند. اگر کارتی به مشکل بخورد، آن را غیرفعال کنید.
          </p>
        </div>
        <Icon name="left" size={16} className="shrink-0 text-muted" />
      </Link>

      {/* ================= ملی پیامک ================= */}
      <div className="card !p-0">
        <h2 className="flex flex-wrap items-center gap-2 border-b border-line p-4 text-sm font-bold">
          <Icon name="chat" size={16} className="text-accent" />
          سرویس پیامک (ملی پیامک)
          <span
            className={`badge mr-auto ${
              isOn ? "bg-success/10 text-success" : "bg-line text-muted"
            }`}
          >
            {isOn ? "فعال" : "غیرفعال"}
          </span>
        </h2>

        <div className="space-y-4 p-4">
          <Alert tone="info">
            تا وقتی این سرویس فعال نشود، کدهای ورود فقط در لاگ سرور نوشته
            می‌شوند و پیامکی برای کاربران ارسال نمی‌شود (حالت توسعه).
          </Alert>

          {/* راهنمای راه‌اندازی */}
          <details className="rounded-xl border border-line p-3 text-xs">
            <summary className="cursor-pointer font-bold text-muted">
              راهنمای راه‌اندازی (۳ قدم)
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pr-5 leading-6 text-muted">
              <li>
                در{" "}
                <a
                  href="http://www.melipayamak.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent underline"
                >
                  پنل ملی پیامک
                </a>{" "}
                ثبت‌نام کنید و نام کاربری پنل را بگیرید.
              </li>
              <li>
                نام کاربری، «کلید API» (یا رمز عبور) و «شماره فرستنده» را در همین
                صفحه وارد کنید. کلید API را از{" "}
                <a
                  href="https://console.melipayamak.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent underline"
                >
                  کنسول ملی پیامک
                </a>{" "}
                می‌گیرید.
              </li>
              <li>
                دکمه «بررسی اتصال» را بزنید؛ اگر موجودی نمایش داده شد، سرویس
                آماده است. با «ارسال تست» از درستی پیامک مطمئن شوید و بعد
                «ارسال پیامک واقعی» را روشن کنید.
              </li>
            </ol>
          </details>

          {/* فیلدها */}
          <div className="grid gap-3 sm:grid-cols-2">
            <MeliField
              label="نام کاربری"
              hint="همان Username پنل ملی پیامک"
              value={drafts.melipayamak_user ?? ""}
              onChange={(v) =>
                setDrafts({ ...drafts, melipayamak_user: v })
              }
              ltr
            />
            <MeliField
              label="رمز عبور"
              hint={
                hasPass && !(drafts.melipayamak_password || "").trim()
                  ? "رمز ذخیره شده است — برای تغییر، رمز جدید بنویسید"
                  : "رمز پنل — ذخیره می‌شود اما هرگز نمایش داده نمی‌شود"
              }
              placeholder={hasPass ? "•••••••• (ذخیره شده)" : ""}
              value={drafts.melipayamak_password ?? ""}
              onChange={(v) =>
                setDrafts({ ...drafts, melipayamak_password: v })
              }
              type={showPass ? "text" : "password"}
              ltr
              action={
                <button
                  type="button"
                  className="btn-quiet text-[11px]"
                  onClick={() => setShowPass((s) => !s)}
                >
                  {showPass ? "پنهان کن" : "نمایش"}
                </button>
              }
            />
            <MeliField
              label="کلید API"
              hint={
                hasApiKey && !(drafts.melipayamak_api_key || "").trim()
                  ? "کلید ذخیره شده است — برای تغییر، کلید جدید بنویسید"
                  : "جایگزین رمز عبور — از بخش «کنسول ملی پیامک» بگیرید"
              }
              placeholder={hasApiKey ? "•••••••• (ذخیره شده)" : ""}
              value={drafts.melipayamak_api_key ?? ""}
              onChange={(v) =>
                setDrafts({ ...drafts, melipayamak_api_key: v })
              }
              type={showPass ? "text" : "password"}
              ltr
            />
            <MeliField
              label="شماره فرستنده"
              hint="مثل 5000678 — پیش‌شماره خط شما"
              value={drafts.melipayamak_sender ?? ""}
              onChange={(v) =>
                setDrafts({ ...drafts, melipayamak_sender: v })
              }
              ltr
              inputMode="numeric"
            />
            <div className="flex flex-col justify-end gap-2">
              <div className="rounded-lg border border-line px-3 py-2">
                <div className="text-[11px] text-muted">شماره فرستنده</div>
                <p className="text-[10px] leading-4 text-muted">
                  {otpMode === "pattern"
                    ? "الگوی خدماتی خودش خط خدماتی را دارد و این مقدار لازم نیست."
                    : "پیش‌شماره خط شما — فقط برای متن آزاد و متد OTP لازم است."}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={(e) =>
                    setDrafts({
                      ...drafts,
                      melipayamak_enabled: e.target.checked ? "true" : "false",
                    })
                  }
                />
                ارسال پیامک واقعی
              </label>
              {!ready && (
                <p className="text-[10px] leading-4 text-warn">
                  برای فعال‌سازی: نام کاربری، شماره فرستنده و دست‌کم یکی از
                  «رمز عبور» یا «کلید API» باید پر باشند.
                </p>
              )}
            </div>
          </div>

          {/* ================= پترن پیامک کد ورود ================= */}
          <div className="space-y-3 rounded-xl border border-line p-3">
            <span className="text-sm font-bold">روش ارسال پیامک کد ورود</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {OTP_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setDrafts({ ...drafts, sms_otp_mode: m.key });
                    save("sms_otp_mode", m.key);
                  }}
                  className={`rounded-lg border p-3 text-right transition-colors ${
                    otpMode === m.key
                      ? "border-accent bg-accent/10"
                      : "border-line hover:bg-ink/[0.02]"
                  }`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="mt-1 text-[10px] leading-5 text-muted">
                    {m.hint}
                  </div>
                </button>
              ))}
            </div>

            {/* متن آزاد: قالب پیامک قابل ویرایش است */}
            {otpMode === "text" && (
              <div className="space-y-2">
                <p className="text-[11px] leading-5 text-muted">
                  متن پیامک را خودتان می‌نویسید. جای{" "}
                  <code>{"{code}"}</code> همان کد تایید قرار می‌گیرد.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    className="input flex-1"
                    aria-label="قالب متن پیامک کد ورود"
                    placeholder="کد ورود آفاق‌اپ: {code}"
                    value={drafts.sms_otp_pattern ?? ""}
                    onChange={(e) =>
                      setDrafts({ ...drafts, sms_otp_pattern: e.target.value })
                    }
                  />
                  <button
                    className="btn-ghost shrink-0"
                    onClick={() => save("sms_otp_pattern")}
                  >
                    ذخیره
                  </button>
                </div>
                <p className="text-[11px] text-muted">
                  پیش‌نمایش:{" "}
                  <span className="font-bold text-accent">
                    {(drafts.sms_otp_pattern || "کد ورود آفاق‌اپ: {code}").replace(
                      /\{code\}/g,
                      "12345",
                    )}
                  </span>
                </p>
              </div>
            )}

            {/* الگوی خدماتی: متن از الگوی تأییدشده پنل می‌آید */}
            {otpMode === "pattern" && (
              <div className="space-y-2 rounded-lg border border-brand/40 bg-accent/5 p-3">
                <p className="text-[11px] leading-5 text-muted">
                  متن پیامک از <b>الگوی تأییدشده</b> در پنل ملی پیامک خوانده
                  می‌شود و ما فقط کد را به‌عنوان متغیر الگو می‌فرستیم. این روش از
                  خط خدماتی اشتراکی ارسال می‌کند، پس برای کد تایید مناسب‌تر است و
                  به شماره فرستنده نیازی ندارد.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px]" htmlFor="meli-body-id">
                      کد الگو (bodyId)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="meli-body-id"
                        className="input"
                        dir="ltr"
                        inputMode="numeric"
                        value={drafts.melipayamak_body_id ?? ""}
                        onChange={(e) =>
                          setDrafts({
                            ...drafts,
                            melipayamak_body_id: e.target.value.replace(/\D/g, ""),
                          })
                        }
                      />
                      <button
                        className="btn-ghost shrink-0"
                        onClick={() => save("melipayamak_body_id")}
                      >
                        ذخیره
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px]">نام الگو</span>
                    <input
                      className="input"
                      dir="ltr"
                      aria-label="نام الگوی خدماتی"
                      value={drafts.melipayamak_pattern_title ?? ""}
                      onChange={(e) =>
                        setDrafts({
                          ...drafts,
                          melipayamak_pattern_title: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted">
                  کد و نام الگو را از پنل ملی پیامک ← توسعه‌دهندگان ← وبسرویس
                  خدماتی (الگو) بگیرید. بعد از تغییر، با «تست الگو» مطمئن شوید.
                </p>
              </div>
            )}
          </div>

          {/* اعلان وضعیت سفارش — مصرف اعتبار پیامک دارد، پس جداگانه روشن می‌شود */}
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={orderSms}
              onChange={(e) => {
                const next = e.target.checked ? "true" : "false";
                setDrafts({ ...drafts, sms_order_notifications: next });
                save("sms_order_notifications", next);
              }}
            />
            <span>
              <span className="font-bold">اعلان پیامکی تغییر وضعیت سفارش</span>
              <span className="block text-[11px] leading-5 text-muted">
                با هر تغییر وضعیت (پذیرش، فاکتور، پرداخت، تحویل، تکمیل، لغو یا
                شکایت) پیامکی برای طرفین سفارش ارسال می‌شود. هر سفارش معمولاً
                ۴ تا ۶ پیامک مصرف می‌کند.
              </span>
            </span>
          </label>

          {/* اعلام کار جدید به اپراتور آفلاین */}
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={newJobAlert}
              onChange={(e) => {
                const next = e.target.checked ? "true" : "false";
                setDrafts({ ...drafts, sms_new_job_alert: next });
                save("sms_new_job_alert", next);
              }}
            />
            <span>
              <span className="font-bold">اعلام کار جدید به اپراتور آفلاین</span>
              <span className="block text-[11px] leading-5 text-muted">
                وقتی سفارش تازه‌ای ثبت شد، به هر اپراتوری که آنلاین نیست پیامک
                می‌رود که چند کار در صف اوست. برای مصرف اعتبار، هر اپراتور حداکثر
                یک‌بار در ساعت پیام می‌گیرد. اپراتورهای آنلاین این پیام را
                نمی‌گیرند چون همان لحظه اعلان داخل برنامه را می‌بینند.
              </span>
            </span>
          </label>

          {/* کمک: شماره‌های مجاز */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-ghost btn-sm"
              disabled={busy}
              onClick={loadNumbers}
            >
              <Icon name="search" size={14} /> شماره‌های مجاز من
            </button>
            {numbers && (
              <span className="text-[11px] text-muted">
                {numbers.ok && (numbers.numbers?.length ?? 0) > 0
                  ? numbers.numbers
                      ?.map((n) => `${n.sender} (${n.number})`)
                      .join("، ")
                  : numbers.ok
                    ? "شماره‌ای ثبت نشده است"
                    : numbers.error}
              </span>
            )}
          </div>

          {/* موجودی */}
          {credit && (
            <div className="rounded-xl border border-line bg-panel2/40 p-3 text-xs">
              {credit.ok ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    موجودی حساب:{" "}
                    <b className="text-success">
                      {Number(credit.credit ?? 0).toLocaleString("fa-IR")}
                    </b>{" "}
                    پیامک
                  </span>
                  <span className="text-muted">{credit.message}</span>
                </div>
              ) : (
                <span className="text-danger">{credit.error}</span>
              )}
            </div>
          )}

          {/* دکمه‌های اقدام */}
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                if (await saveAll()) flash("تنظیمات ملی پیامک ذخیره شد ✓");
                setBusy(false);
              }}
            >
              <Icon name="check" size={15} />
              ذخیره تنظیمات
            </button>
            <button
              className="btn-ghost"
              disabled={busy || !ready}
              onClick={loadCredit}
            >
              بررسی اتصال و موجودی
            </button>
          </div>

          {/* تست ارسال — لازم نیست سرویس از قبل فعال باشد تا بتوان تست کرد */}
          <div className="rounded-xl border border-line p-3">
            <div className="mb-2 text-xs font-bold text-muted">
              ارسال پیامک آزمایشی
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                className="input max-w-[190px]"
                dir="ltr"
                inputMode="numeric"
                placeholder="09xxxxxxxxx"
                aria-label="شماره برای پیامک آزمایشی"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <button
                className="btn-ghost"
                disabled={busy || !ready}
                onClick={sendTest}
                title={ready ? "" : "فیلدهای لازم را کامل کنید"}
              >
                <Icon name="send" size={15} />
                {otpMode === "pattern"
                  ? "تست الگوی خدماتی"
                  : otpMode === "otp"
                    ? "تست متد OTP"
                    : "ارسال تست"}
              </button>
            </div>
            {!isOn && ready && (
              <p className="mt-2 text-[11px] text-warn">
                سرویس هنوز خاموش است؛ تست کار می‌کند ولی تا وقتی «ارسال پیامک
                واقعی» را روشن نکنید، پیامکی برای کاربران واقعی ارسال نمی‌شود.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* کمیسیون */}
      <div className="card !p-0">
        <h2 className="border-b border-line p-4 text-sm font-bold">
          درصد کمیسیون پلتفرم
        </h2>
        <div className="divide-y divide-line">
          {commissions.map((r) => (
            <div key={r.key} className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex-1 text-sm font-bold">{r.label || r.key}</div>
              <input
                className="input !w-20 text-center"
                aria-label={r.label || r.key}
                dir="ltr"
                inputMode="numeric"
                value={drafts[r.key] ?? ""}
                onChange={(e) =>
                  setDrafts({ ...drafts, [r.key]: e.target.value })
                }
              />
              <span className="text-sm text-muted">٪</span>
              <button className="btn-ghost" onClick={() => save(r.key)}>
                ذخیره
              </button>
            </div>
          ))}
        </div>
        <p className="border-t border-line px-4 py-3 text-xs leading-5 text-muted">
          کمیسیون اپراتور آزاد و موسسه جداگانه محاسبه می‌شود — هنگام صدور
          فاکتور، درصد متناسب با نوع مجری کسر می‌گردد.
        </p>
      </div>

      {/* بقیه تنظیمات */}
      <div className="card !p-0 divide-y divide-line">
        {others.map((r) => (
          <div
            key={r.key}
            className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex-1 text-sm font-bold">{r.label || r.key}</div>
            <input
              className="input sm:max-w-xs sm:flex-1"
              aria-label={r.label || r.key}
              value={drafts[r.key] ?? ""}
              onChange={(e) =>
                setDrafts({ ...drafts, [r.key]: e.target.value })
              }
            />
            <button className="btn-ghost" onClick={() => save(r.key)}>
              ذخیره
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** فیلد تنظیمات ملی پیامک */
function MeliField({
  label,
  hint,
  value,
  onChange,
  ltr,
  type = "text",
  inputMode,
  placeholder,
  action,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  ltr?: boolean;
  type?: string;
  inputMode?: "numeric" | "text";
  placeholder?: string;
  action?: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      <div className="flex items-center gap-1">
        <input
          className="input"
          dir={ltr ? "ltr" : undefined}
          type={type}
          inputMode={inputMode}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {action}
      </div>
      {hint && <span className="text-[10px] text-muted">{hint}</span>}
    </label>
  );
}