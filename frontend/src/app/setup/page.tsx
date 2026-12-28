"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { formatOtpCountdown, normalizeDigits } from "@/lib/useOtpResendCooldown";

type Step = "credentials" | "otp" | "done";

export default function FirstRunSetupPage() {
  const [step, setStep] = useState<Step>("credentials");
  const [phone, setPhone] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [tokenRequired, setTokenRequired] = useState(false);
  const [testModeAllowed, setTestModeAllowed] = useState(false);
  const [statusReady, setStatusReady] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [smsApiMode, setSmsApiMode] = useState<"console" | "legacy">("legacy");
  const [showApiKey, setShowApiKey] = useState(false);
  const [smsUser, setSmsUser] = useState("");
  const [smsApiKey, setSmsApiKey] = useState("");
  const [sender, setSender] = useState("");
  const [bodyId, setBodyId] = useState("378438");
  const [testMode, setTestMode] = useState(false);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/setup/status", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("وضعیت راه‌اندازی در دسترس نیست");
        return res.json();
      })
      .then((data) => {
        if (data && data.setupRequired === false) {
          window.location.replace("/login");
          return;
        }
        if (data?.setupRequired !== true) throw new Error("وضعیت راه‌اندازی نامعتبر است");
        setTokenRequired(data.setupTokenRequired === true);
        setTestModeAllowed(data.testModeAllowed === true);
        setStatusReady(true);
      })
      .catch(() => setError("وضعیت راه‌اندازی دریافت نشد؛ صفحه را دوباره بارگذاری کنید."));
  }, []);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  async function requestOtp(event?: FormEvent) {
    event?.preventDefault();
    if (!statusReady || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/setup/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(tokenRequired ? { "X-Setup-Token": setupToken.trim() } : {}) },
        body: JSON.stringify({
          phone, firstName, lastName, smsApiMode, smsUser: smsApiMode === "legacy" ? smsUser.trim() : "", smsApiKey: smsApiKey.trim(),
          smsSender: sender, otpBodyId: bodyId, testMode,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        if (response.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0) {
          setRemaining(retryAfter);
        }
        throw new Error(typeof data.detail === "string" ? data.detail : "اطلاعات واردشده معتبر نیست");
      }
      setDevCode(data.devCode || "");
      setRemaining(data.resendAfter ?? 180);
      setStep("otp");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function finish(event: FormEvent) {
    event.preventDefault();
    if (!statusReady || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/setup/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(tokenRequired ? { "X-Setup-Token": setupToken.trim() } : {}) },
        body: JSON.stringify({ phone, code, firstName, lastName, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(typeof data.detail === "string" ? data.detail : "تکمیل راه‌اندازی انجام نشد");
      setSmsApiKey("");
      setSetupToken("");
      setPassword("");
      setCode("");
      setDevCode("");
      setStep("done");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-xl border border-line bg-panel px-4 py-3 text-sm outline-none focus:border-accent";
  return (
    <main className="min-h-screen bg-bg px-4 py-10 text-ink" dir="rtl">
      <section className="mx-auto max-w-xl space-y-6">
        <header className="space-y-2 text-center">
          <span className="text-sm font-bold text-accent">آفاق‌اپ · راه‌اندازی اولیه</span>
          <h1 className="text-2xl font-black">آفاق‌اپ را آماده کنید</h1>
          <p className="text-sm leading-7 text-muted">اطلاعات مالک را وارد کنید، روش دریافت کد را انتخاب کنید و شماره را تایید کنید.</p>
        </header>
        <div className="card space-y-5 p-5 sm:p-7">
          {step !== "done" && <ol aria-label="مراحل راه‌اندازی" className="grid grid-cols-2 gap-2 text-center text-xs sm:text-sm">
            <li className={`rounded-lg px-2 py-2 ${step === "credentials" ? "bg-accent/10 font-bold text-accent" : "bg-panel2 text-muted"}`}>۱. اطلاعات مالک و پیامک</li>
            <li className={`rounded-lg px-2 py-2 ${step === "otp" ? "bg-accent/10 font-bold text-accent" : "bg-panel2 text-muted"}`}>۲. تایید شماره همراه</li>
          </ol>}
          {step === "done" ? (
            <div className="space-y-4 text-center">
              <h2 className="text-xl font-bold">راه‌اندازی انجام شد</h2>
              <p className="text-sm text-muted">حساب مالک ساخته شد. اکنون وارد پنل شوید.</p>
              <a className="btn-primary inline-flex" href="/login">ورود به آفاق‌اپ</a>
            </div>
          ) : (
            <>
              {error && <div role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{error}</div>}
              {step === "credentials" ? (
                <form className="space-y-4" onSubmit={requestOtp}>
                  {!statusReady && !error && <p className="text-sm text-muted" role="status">بررسی وضعیت راه‌اندازی…</p>}
                  {tokenRequired && <label className="block space-y-2 text-sm font-semibold">توکن خصوصی راه‌اندازی<input className={field} type="password" dir="ltr" autoComplete="off" maxLength={256} value={setupToken} onChange={(e) => setSetupToken(e.target.value)} required /><small className="block text-muted">توکن SETUP_TOKEN را از فایل خصوصی runtime.conf سرور دریافت کنید؛ این توکن با API Key پیامک متفاوت است.</small></label>}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm font-semibold">نام مالک<input className={field} autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required /></label>
                    <label className="space-y-2 text-sm font-semibold">نام خانوادگی مالک<input className={field} autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} required /></label>
                  </div>
                  <label className="block space-y-2 text-sm font-semibold">شماره همراه مالک<input className={field} inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(normalizeDigits(e.target.value))} placeholder="0912…" required /></label>
                  <label className="block space-y-2 text-sm font-semibold">رمز عبور پنل مدیریت (ورود اضطراری بدون اس‌ام‌اس)<input className={field} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tokenRequired ? "حداقل ۱۲ کاراکتر" : "حداقل ۶ کاراکتر"} minLength={tokenRequired ? 12 : 6} required /></label>

                  <fieldset className="space-y-3 rounded-xl border border-line p-4">
                    <legend className="px-1 text-sm font-bold">روش ارسال OTP</legend>
                    {testModeAllowed && <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-panel2/50 p-3 text-sm">
                      <input type="radio" name="smsMode" checked={testMode} onChange={() => setTestMode(true)} />
                      <span><b>حالت تست</b><small className="mt-1 block text-muted">پیامک ارسال نمی‌شود و کد تست در همین صفحه نمایش داده می‌شود.</small></span>
                    </label>}
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-panel2/50 p-3 text-sm">
                      <input type="radio" name="smsMode" checked={!testMode} onChange={() => setTestMode(false)} />
                      <span><b>اتصال به ملی‌پیامک</b><small className="mt-1 block text-muted">برای دریافت واقعی کد، API Key و شناسه الگوی تاییدشده را وارد کنید.</small></span>
                    </label>
                  </fieldset>

                  {!testMode && <div className="space-y-4 rounded-xl border border-line p-4">
                    <h2 className="font-bold">تنظیم پنل ملی‌پیامک</h2>
                    <label className="block space-y-2 text-sm">نوع API<select className={field} value={smsApiMode} onChange={(e) => setSmsApiMode(e.target.value as "console" | "legacy")}><option value="legacy">وب‌سرویس خدماتی REST (نام کاربری + API Key)</option><option value="console">کنسول ملی‌پیامک (فقط API Key)</option></select></label>
                    {smsApiMode === "legacy" && <label className="block space-y-2 text-sm">نام کاربری پنل<input className={field} autoComplete="username" value={smsUser} onChange={(e) => setSmsUser(e.target.value)} required /></label>}
                    <label className="block space-y-2 text-sm">API Key ملی‌پیامک<input className={field} dir="ltr" type={showApiKey ? "text" : "password"} autoComplete="new-password" spellCheck={false} value={smsApiKey} onChange={(e) => setSmsApiKey(e.target.value)} required /></label>
                    <button type="button" className="text-sm text-accent" onClick={() => setShowApiKey((value) => !value)}>{showApiKey ? "پنهان کردن کلید" : "نمایش کلید"}</button>
                    <p className="text-xs leading-6 text-muted">{smsApiMode === "console" ? "فقط کلید صادرشده در کنسول ملی‌پیامک را وارد کنید. کلید پنل وب‌سرویس خدماتی در این حالت معتبر نیست." : "API Key بخش توسعه‌دهندگان پنل ملی‌پیامک را همراه نام کاربری همان حساب وارد کنید. این روش برای الگوی خدماتی اشتراکی (BaseServiceNumber) است."}</p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="space-y-2 text-sm">سرشماره پیامک (اختیاری برای OTP)<input className={field} value={sender} onChange={(e) => setSender(e.target.value)} /></label>
                      <label className="space-y-2 text-sm">شناسه الگوی OTP<input className={field} inputMode="numeric" value={bodyId} onChange={(e) => setBodyId(normalizeDigits(e.target.value))} required /></label>
                    </div>
                  </div>}
                  <button className="btn-primary w-full" disabled={!statusReady || busy || remaining > 0}>{busy ? "در حال ارسال…" : remaining > 0 ? `ارسال مجدد تا ${formatOtpCountdown(remaining)}` : testMode ? "ادامه و دریافت کد تست" : "ارسال کد OTP"}</button>
                </form>
              ) : (
                <form className="space-y-4" onSubmit={finish}>
                  <p className="text-sm leading-7 text-muted">کد تایید برای شماره <b dir="ltr">{phone}</b> فرستاده شد.</p>
                  {devCode && <div className="rounded-xl bg-accent/10 p-4 text-sm">کد تست: <b className="font-mono">{devCode}</b></div>}
                  <label className="block space-y-2 text-sm font-semibold">کد پنج‌رقمی<input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={5} value={code} onChange={(e) => setCode(normalizeDigits(e.target.value).replace(/\D/g, ""))} required /></label>
                  <button className="btn-primary w-full" disabled={busy || code.length !== 5}>{busy ? "در حال ثبت…" : "تایید و ساخت حساب مالک"}</button>
                  <button type="button" className="btn-quiet w-full" disabled={busy || remaining > 0} onClick={() => requestOtp()}>
                    {remaining > 0 ? `ارسال مجدد کد تا ${formatOtpCountdown(remaining)}` : "ارسال دوباره کد"}
                  </button>
                  <button type="button" className="w-full py-2 text-sm text-muted" onClick={() => { setStep("credentials"); setError(""); }}>بازگشت به تنظیمات</button>
                </form>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
