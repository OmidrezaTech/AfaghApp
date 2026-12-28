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
  "melipayamak_api_mode",
  "melipayamak_user",
  "melipayamak_api_key",
  "melipayamak_sender",
  "melipayamak_otp_body_id",
  "sms_otp_resend_minutes",
  "melipayamak_job_body_id",
  "sms_new_job_alert",
  "sms_new_job_interval_minutes",
  "sms_new_job_min_count",
  "sms_new_job_start_time",
  "sms_new_job_end_time",
  "melipayamak_enabled",
];

const LEGACY_MELI_KEYS = [
  "melipayamak_password",
  "melipayamak_use_otp_method",
  "sms_otp_mode",
  "melipayamak_body_id",
  "melipayamak_pattern_title",
  "sms_otp_pattern",
  "sms_order_notifications",
];

const ON_VALUES = ["1", "true", "yes", "on", "فعال"];
const onValue = (v?: string) => ON_VALUES.includes((v ?? "").toLowerCase());
const CONTACT_FIELDS = [
  { key: "support_phone", label: "تلفن پشتیبانی", type: "tel" },
  { key: "support_email", label: "ایمیل پشتیبانی", type: "email" },
  { key: "support_address", label: "نشانی تماس", type: "text" },
];

export default function AdminSettings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  // --- ملی پیامک ---
  const [showApiKey, setShowApiKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testSampleCount, setTestSampleCount] = useState("5");
  const [credit, setCredit] = useState<{
    ok: boolean;
    credit?: number | string;
    error?: string;
    message?: string;
  } | null>(null);
  const [numbers, setNumbers] = useState<
    { ok: boolean; error?: string; numbers?: { number: string; sender: string }[] }
  | null>(null);

  const [testMode, setTestMode] = useState(false);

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
    // وضعیت واقعی حالت آزمایشی از سرور پرسیده می‌شود تا بنر هشدار دقیق باشد
    api
      .get<{ debugMode?: boolean }>("/api/settings/sms/melipayamak/status")
      .then((s) => setTestMode(!!s.debugMode))
      .catch(() => {});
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
    const interval = Number(drafts.sms_new_job_interval_minutes || 60);
    const minimum = Number(drafts.sms_new_job_min_count || 1);
    const otpResendMinutes = Number(drafts.sms_otp_resend_minutes || 3);
    const startTime = drafts.sms_new_job_start_time || "08:00";
    const endTime = drafts.sms_new_job_end_time || "22:00";
    if (!Number.isInteger(interval) || interval < 1 || interval > 10080) {
      setError("فاصله ارسال باید بین ۱ تا ۱۰۰۸۰ دقیقه باشد");
      return false;
    }
    if (!Number.isInteger(minimum) || minimum < 1 || minimum > 10000) {
      setError("حداقل تعداد کار باید بین ۱ تا ۱۰۰۰۰ باشد");
      return false;
    }
    if (!Number.isInteger(otpResendMinutes) || otpResendMinutes < 1 || otpResendMinutes > 60) {
      setError("فاصله ارسال مجدد OTP باید بین ۱ تا ۶۰ دقیقه باشد");
      return false;
    }
    if (![startTime, endTime].every((value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value))) {
      setError("ساعت شروع و پایان باید در قالب ۲۴ساعته مثل 08:30 باشند");
      return false;
    }
    try {
      const values = {
        ...Object.fromEntries(MELI_KEYS.map((key) => [key, drafts[key] ?? ""])),
        sms_new_job_interval_minutes: String(interval),
        sms_new_job_min_count: String(minimum),
        sms_otp_resend_minutes: String(otpResendMinutes),
        sms_new_job_start_time: startTime, sms_new_job_end_time: endTime,
      };
      const result = await api.post<{ debugModeDisabled?: boolean; debugModeEnabled?: boolean }>("/api/settings/sms/melipayamak/config", { values });
      if (result?.debugModeDisabled) setTestMode(false);
      if (result?.debugModeEnabled) setTestMode(true);
      // Do not retain a newly entered secret in the UI after the save.
      if (drafts.melipayamak_api_key?.trim()) {
        setRows((current) => current?.map((row) => row.key === "melipayamak_api_key" ? { ...row, value: "", hasValue: true } : row) ?? null);
      }
      setDrafts((value) => ({ ...value, melipayamak_api_key: "" }));
      setShowApiKey(false);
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

  const sendTest = async (scenario: "otp" | "new_jobs") => {
    const phone = testPhone.trim().replace(/[\s-]/g, "");
    if (!/^09\d{9}$/.test(phone))
      return setError("شماره را به‌صورت ۱۱ رقمی مثل 09121234567 وارد کنید");
    const sampleCount = Number(testSampleCount);
    if (
      scenario === "new_jobs" &&
      (!Number.isInteger(sampleCount) || sampleCount < 1 || sampleCount > 10000)
    )
      return setError("تعداد نمونه تست باید بین ۱ تا ۱۰۰۰۰ باشد");
    setBusy(true);
    setError("");
    setOk("");
    try {
      // تنظیمات باید اول ذخیره شده باشند تا تست با مقادیر واقعی انجام شود
      if (!(await saveAll())) return;
      const r = await api.post<{ bodyId?: string; debugModeDisabled?: boolean }>(
        "/api/settings/sms/melipayamak/test",
        {
          phone,
          scenario,
          sampleCount: scenario === "new_jobs" ? sampleCount : 5,
        },
      );
      // اگر سرویس فعال بوده، حالت آزمایشی ورود همین الان خاموش شده است
      if (r?.debugModeDisabled) {
        setTestMode(false);
        flash(
          "پیامک آزمایشی ارسال شد ✓ — حالت آزمایشی ورود خاموش شد؛ از این پس کد تایید واقعی با پیامک می‌رسد.",
        );
      } else {
        flash(`پیامک آزمایشی با الگوی ${r?.bodyId ?? ""} ارسال شد ✓`);
      }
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
    (r) =>
      !commissionKeys.includes(r.key) &&
      !MELI_KEYS.includes(r.key) &&
      !LEGACY_MELI_KEYS.includes(r.key) &&
      !CONTACT_FIELDS.some(({ key }) => key === r.key) &&
      !["public_guides_and_notices_initialized", "recruitment_guides_unpublished", "home_notice_examples_initialized", "external_registration_notices_initialized"].includes(r.key),
  );

  const isOn = onValue(drafts.melipayamak_enabled);
  // رمز و کلید هرگز از سرور برنمی‌گردند؛ اگر قبلاً ذخیره شده باشند با
  // hasValue می‌فهمیم تا فیلد خالی، مقدار ذخیره‌شده را پاک نکند.
  const hasApiKey =
    !!(drafts.melipayamak_api_key || "").trim() ||
    rows.some(
      (r) =>
        r.key === "melipayamak_api_key" && r.hasValue,
    );
  const newJobAlert = onValue(drafts.sms_new_job_alert);
  const hasOtpBodyId = !!(drafts.melipayamak_otp_body_id ?? "").trim();
  const hasJobBodyId = !!(drafts.melipayamak_job_body_id ?? "").trim();
  const ready =
    (drafts.melipayamak_api_mode === "console" || !!(drafts.melipayamak_user || "").trim()) &&
    hasApiKey &&
    hasOtpBodyId;
  const canConnect =
    (drafts.melipayamak_api_mode === "console" || !!(drafts.melipayamak_user || "").trim()) && hasApiKey;

  return (
    <div className="space-y-4">
      <h1 className="page-title flex items-center gap-2">
        <Icon name="gear" size={22} />
        تنظیمات کلان سیستم
      </h1>
      {error && <Alert>{error}</Alert>}
      {ok && <Alert tone="success">{ok}</Alert>}

      <section className="card divide-y divide-line !p-0" aria-labelledby="site-contact-settings">
        <h2 id="site-contact-settings" className="flex items-center gap-2 p-4 text-sm font-bold">
          <Icon name="headset" size={17} className="text-accent" /> اطلاعات تماس سایت
        </h2>
        {CONTACT_FIELDS.map(({ key, label, type }) => (
          <form key={key} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center" onSubmit={(event) => {
            event.preventDefault();
            void save(key, (drafts[key] ?? "").trim());
          }}>
            <label htmlFor={key} className="flex-1 text-sm font-bold">{label}</label>
            <input id={key} type={type} dir={type === "text" ? "rtl" : "ltr"}
              className="input sm:max-w-xs sm:flex-1" maxLength={500}
              value={drafts[key] ?? ""}
              onChange={(event) => setDrafts({ ...drafts, [key]: event.target.value })}
            />
            <button type="submit" className="btn-ghost" aria-label={`ذخیرهٔ ${label}`}>ذخیره</button>
          </form>
        ))}
      </section>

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

      {/* ================= تنظیمات حرفه‌ای پیامک ================= */}
      <div className="card !p-0">
        <h2 className="flex flex-wrap items-center gap-2 border-b border-line p-4 text-sm font-bold">
          <Icon name="chat" size={16} className="text-accent" />
          درگاه پیامک ملی‌پیامک
          <span
            className={isOn ? "badge mr-auto bg-success/10 text-success" : "badge mr-auto bg-line text-muted"}
          >
            {isOn ? "ارسال واقعی فعال" : "ارسال واقعی خاموش"}
          </span>
        </h2>

        <div className="space-y-4 p-4">
          {/* حالت آزمایشی: تا وقتی پیامک راه‌اندازی نشده، ورود با کد ثابت ممکن است */}
          {testMode && (
            <Alert tone="warn">
              <b>حالت آزمایشی ورود فعال است.</b> کد تایید با ۱۲۳۴۵ یکسان است و
              هیچ پیامکی ارسال نمی‌شود. به‌محض اینکه سرویس پیامک را فعال کنید یا
              یک ارسال آزمایشی موفق بزنید، این حالت خودکار خاموش می‌شود و کد تایید
              واقعی با پیامک به گوشی شما می‌رسد.
            </Alert>
          )}

          <Alert tone="info">
            نوع اتصال متناسب با کلید خود را انتخاب کنید. پیامک‌های OTP و اعلان کار جدید با وب‌سرویس الگوی خدماتی ارسال می‌شوند؛ برای هرکدام یک الگوی جداگانه و تأییدشده در پنل ملی‌پیامک ثبت کنید.
          </Alert>

          <details className="rounded-xl border border-line p-3 text-xs">
            <summary className="cursor-pointer font-bold text-muted">
              راه‌اندازی و قالب متغیرها
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pr-5 leading-6 text-muted">
              <li>API Key و نوع اتصال را وارد کنید؛ نام کاربری فقط برای وب‌سرویس قدیمی و فرستنده فقط برای متن آزاد لازم است. API Key رمزگذاری‌شده فقط در سرور ذخیره می‌شود.</li>
              <li>در پنل ملی‌پیامک دو متن خدماتی تأییدشده بسازید: OTP با یک متغیر <code>{"{0}"}</code> و اعلان کار جدید با یک متغیر برای تعداد کارهای صف. نشانی سایت یا صفحه رسمی اپ را هم طبق ضوابط ملی‌پیامک در متن درج کنید.</li>
              <li>شناسه هر الگو را در فیلد همان بخش بگذارید. سامانه بسته به نوع اتصال، متغیرها را در قالب مناسب می‌فرستد.</li>
              <li>اتصال را بررسی کنید، سپس برای هر الگو پیامک آزمایشی بفرستید. تست پیامک واقعی ارسال می‌کند و از اعتبار حساب کم می‌شود.</li>
            </ol>
          </details>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold">
              نوع اتصال API
              <select className="input w-full" value={drafts.melipayamak_api_mode || "legacy"} onChange={(e) => setDrafts({ ...drafts, melipayamak_api_mode: e.target.value })}>
                <option value="legacy">وب‌سرویس خدماتی REST (نام کاربری + API Key)</option>
                <option value="console">کنسول (فقط API Key)</option>
              </select>
            </label>
            {drafts.melipayamak_api_mode !== "console" && <MeliField
              label="نام کاربری API"
              hint="نام کاربری همان حساب پنل ملی‌پیامک"
              value={drafts.melipayamak_user ?? ""}
              onChange={(v) => setDrafts({ ...drafts, melipayamak_user: v })}
              ltr
            />}
            <MeliField
              label="API Key ملی‌پیامک"
              hint={
                hasApiKey && !(drafts.melipayamak_api_key || "").trim()
                  ? "API Key قبلی ذخیره است؛ برای تغییر، مقدار تازه وارد کنید"
                  : "کلید متناسب با نوع اتصال انتخاب‌شده را از همان پنل بردارید"
              }
              placeholder={hasApiKey ? "•••••••• (ذخیره شده)" : ""}
              value={drafts.melipayamak_api_key ?? ""}
              onChange={(v) =>
                setDrafts({ ...drafts, melipayamak_api_key: v })
              }
              type={showApiKey ? "text" : "password"}
              ltr
              action={
                <button
                  type="button"
                  className="btn-quiet text-[13px]"
                  onClick={() => setShowApiKey((s) => !s)}
                >
                  {showApiKey ? "پنهان کن" : "نمایش"}
                </button>
              }
            />
            <MeliField
              label="شماره فرستنده"
              hint="مانند تنظیمات درگاه WP-SMS؛ برای ارسال متن آزاد استفاده می‌شود"
              value={drafts.melipayamak_sender ?? ""}
              onChange={(v) => setDrafts({ ...drafts, melipayamak_sender: v })}
              ltr
              inputMode="numeric"
            />
            <label className="flex cursor-pointer items-center gap-2 self-end rounded-lg border border-line px-3 py-3 text-sm">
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
              فعال‌سازی ارسال واقعی
            </label>
          </div>

          <section className="space-y-3 rounded-xl border border-line p-3">
            <div>
              <h3 className="text-sm font-bold">ورود و ثبت‌نام با OTP</h3>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                شناسه الگوی تأییدشده را وارد کنید. تنها مقدار کد یک‌بارمصرف به‌عنوان متغیر الگو فرستاده می‌شود.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <MeliField
                label="شناسه الگوی OTP (bodyId)"
                hint="الگو باید در پنل ملی‌پیامک تأیید شده باشد"
                value={drafts.melipayamak_otp_body_id ?? ""}
                onChange={(v) =>
                  setDrafts({
                    ...drafts,
                    melipayamak_otp_body_id: v.replace(/\D/g, ""),
                  })
                }
                ltr
                inputMode="numeric"
              />
              <MeliField
                label="ارسال مجدد کد OTP پس از چند دقیقه"
                hint="پیش‌فرض ۳ دقیقه؛ شمارش معکوس ورود و ثبت‌نام از همین مقدار استفاده می‌کند"
                value={drafts.sms_otp_resend_minutes ?? "3"}
                onChange={(v) =>
                  setDrafts({ ...drafts, sms_otp_resend_minutes: v.replace(/\D/g, "") })
                }
                ltr
                inputMode="numeric"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex-1">
                <h3 className="text-sm font-bold">اعلان کار جدید به اپراتورها</h3>
                <p className="mt-1 text-[13px] leading-5 text-muted">
                  فقط اپراتورهای آفلاین پیام می‌گیرند. تعداد کارهای باز در صف به‌عنوان متغیر الگو فرستاده می‌شود.
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={newJobAlert}
                  onChange={(e) =>
                    setDrafts({
                      ...drafts,
                      sms_new_job_alert: e.target.checked ? "true" : "false",
                    })
                  }
                />
                فعال
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <MeliField
                label="شناسه الگوی کار جدید (bodyId)"
                hint="متن الگو در ملی‌پیامک باید یک متغیر برای تعداد کارهای صف داشته باشد"
                value={drafts.melipayamak_job_body_id ?? ""}
                onChange={(v) =>
                  setDrafts({
                    ...drafts,
                    melipayamak_job_body_id: v.replace(/\D/g, ""),
                  })
                }
                ltr
                inputMode="numeric"
              />
              <MeliField
                label="فاصله ارسال برای هر اپراتور (دقیقه)"
                hint="پیش‌فرض ۶۰ دقیقه؛ اگر کارها در صف بمانند worker پس‌زمینه در اولین بررسی بعد از فاصله، دوباره اعلان می‌کند"
                value={drafts.sms_new_job_interval_minutes ?? "60"}
                onChange={(v) =>
                  setDrafts({ ...drafts, sms_new_job_interval_minutes: v })
                }
                ltr
                inputMode="numeric"
              />
              <MeliField
                label="حداقل کارهای باز در صف"
                hint="اگر تعداد کارها کمتر از این مقدار باشد، پیامکی نمی‌رود"
                value={drafts.sms_new_job_min_count ?? "1"}
                onChange={(v) =>
                  setDrafts({ ...drafts, sms_new_job_min_count: v })
                }
                ltr
                inputMode="numeric"
              />
              <MeliField
                label="شروع بازه ارسال پیامک"
                hint="ساعت ایران، قالب ۲۴ساعته؛ پیش‌فرض 08:00. اگر ساعت شروع و پایان برابر باشند، ارسال شبانه‌روزی است."
                value={drafts.sms_new_job_start_time ?? "08:00"}
                type="time"
                onChange={(v) =>
                  setDrafts({ ...drafts, sms_new_job_start_time: v })
                }
                ltr
                placeholder="08:00"
              />
              <MeliField
                label="پایان بازه ارسال پیامک"
                hint="پیش‌فرض 22:00؛ اگر پایان قبل از شروع باشد، بازه از نیمه‌شب عبور می‌کند"
                value={drafts.sms_new_job_end_time ?? "22:00"}
                type="time"
                onChange={(v) =>
                  setDrafts({ ...drafts, sms_new_job_end_time: v })
                }
                ltr
                placeholder="22:00"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-line p-3">
            <h3 className="text-sm font-bold">محیط تست و وضعیت اتصال</h3>
            <div className="flex flex-wrap items-end gap-2">
              <MeliField
                label="شماره موبایل تست"
                hint="شماره‌ای که دسترسی به آن دارید"
                value={testPhone}
                onChange={setTestPhone}
                ltr
                inputMode="numeric"
                placeholder="0912xxxxxxx"
              />
              <MeliField
                label="تعداد نمونه برای تست اعلان"
                hint="این عدد فقط برای پیامک تستی است"
                value={testSampleCount}
                onChange={setTestSampleCount}
                ltr
                inputMode="numeric"
              />
              <button
                className="btn-ghost"
                disabled={busy || !canConnect}
                onClick={loadCredit}
              >
                بررسی اتصال ذخیره‌شده و اعتبار
              </button>
              <button
                className="btn-ghost"
                disabled={busy || drafts.melipayamak_api_mode === "console"}
                onClick={loadNumbers}
              >
                شماره‌های مجاز
              </button>
              <button
                className="btn-ghost"
                disabled={busy || !ready}
                onClick={() => sendTest("otp")}
              >
                تست ارسال OTP
              </button>
              <button
                className="btn-ghost"
                disabled={busy || !canConnect || !hasJobBodyId}
                onClick={() => sendTest("new_jobs")}
              >
                تست اعلان کار جدید
              </button>
            </div>
            {credit && (
              <div className="rounded-lg border border-line bg-panel2/40 p-3 text-xs">
                {credit.ok ? (
                  <span>
                    اتصال برقرار است — موجودی:{" "}
                    <b className="text-success">
                      {Number(credit.credit ?? 0).toLocaleString("fa-IR")}
                    </b>{" "}
                    پیامک
                  </span>
                ) : (
                  <span className="text-danger">{credit.error}</span>
                )}
              </div>
            )}
            {numbers && (
              <p className="text-[13px] text-muted">
                {numbers.ok
                  ? (numbers.numbers ?? [])
                      .map((n) => n.sender + " (" + n.number + ")")
                      .join("، ") || "شماره فرستنده‌ای ثبت نشده است"
                  : numbers.error}
              </p>
            )}
          </section>

          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                if (await saveAll()) flash("تنظیمات پیامک ذخیره شد ✓");
                setBusy(false);
              }}
            >
              <Icon name="check" size={15} />
              ذخیره همه تنظیمات پیامک
            </button>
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
      {hint && <span className="text-[12px] text-muted">{hint}</span>}
    </label>
  );
}
