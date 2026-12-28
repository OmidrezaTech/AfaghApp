"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/lib/store";
import type { User } from "@/lib/types";
import Icon from "@/components/Icon";
import { Alert } from "@/components/ui";
import {
  formatOtpCountdown,
  normalizeDigits,
  useOtpResendCooldown,
} from "@/lib/useOtpResendCooldown";

function mobileInput(value: string) {
  let digits = normalizeDigits(value).replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length >= 12)
    digits = `0${digits.slice(2)}`;
  return digits.slice(0, 11);
}

function customerDestination() {
  const params = new URLSearchParams(window.location.search);
  const item = params.get("service");
  if (item && /^\d{1,10}$/.test(item)) return `/app/new?service=${item}`;
  return params.get("track") === "1" ? "/app/history" : "/app";
}

/**
 * ورود بدون انتخاب نقش — سیستم خودش تشخیص می‌دهد کاربر چه نقشی دارد.
 * شماره جدید = مشتری؛ بعد از تایید کد، نام و نام خانوادگی پرسیده می‌شود و مستقیم وارد پنل می‌شود.
 * اپراتور/موسسه از صفحه ثبت‌نام اپراتور اقدام می‌کند.
 */
export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuth((s) => s.setAuth);
  const user = useAuth((s) => s.user);

  const [step, setStep] = useState<"phone" | "password" | "otp" | "profile">("phone");
  const [phone, setPhone] = useState("");
  const phoneValid = /^09\d{9}$/.test(phone);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pending, setPending] = useState<{ token: string; user: User } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { remainingSeconds, startCooldown } = useOtpResendCooldown(phone);

  useEffect(() => {
    const destination = customerDestination();
    if (user?.role === "customer" && user.status === "active" && destination !== "/app") router.replace(destination);
  }, [router, user]);

  // کارمند به اولین بخشی می‌رود که واقعاً به آن دسترسی دارد؛ اگر هیچ
  // دسترسی‌ای نداشته باشد به پنل کارمندان می‌رود تا پیام روشن ببیند.
  const STAFF_HOME: Record<string, string> = {
    dashboard: "/admin",
    chats: "/support",
    users: "/admin/users",
    orders: "/admin/orders",
    finance: "/admin/payments",
    complaints: "/support/complaints",
    arbitration: "/admin/arbitration",
    services: "/admin/rate-card",
    institutes: "/admin/institutes",
    staff: "/admin/staff",
    content: "/admin/blog",
    deposit_cards: "/admin/deposit-cards",
    settings: "/admin/settings",
  };
  // ترتیب اولویت: بخش‌های روزمره جلوتر از تنظیمات
  const STAFF_ORDER = Object.keys(STAFF_HOME);
  const ROLE_HOME_MAP: Record<string, string> = {
    customer: "/app",
    operator: "/operator",
    institute_manager: "/institute",
    support: "/admin",
    admin: "/admin",
  };

  const homeOf = (
    role: string | undefined,
    permissions?: Record<string, boolean>,
  ): string => {
    if (role === "support" && permissions) {
      const first = STAFF_ORDER.find((k) => permissions[k]);
      return first ? STAFF_HOME[first] : "/admin";
    }
    return (role && ROLE_HOME_MAP[role]) || "/app";
  };

  const handlePhoneSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await api.get<{ exists: boolean; hasPassword: boolean; role?: string }>(`/api/auth/check-user?phone=${phone}`);
      if (res.hasPassword) {
        setStep("password");
      } else {
        await sendOtp();
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loginWithPassword = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{
        token: string;
        user: User;
        created: boolean;
        needsAdminApproval: boolean;
      }>("/api/auth/login-password", { phone, password });
      setToken(r.token);
      setAuth(r.token, r.user);
      router.replace(r.user.role === "customer" ? customerDestination() : homeOf(r.user.role, r.user.permissions));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const sendOtp = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{
        ok: boolean;
        devCode?: string;
        resendAfter?: number;
      }>("/api/auth/request-otp", { phone });
      setDevCode(r.devCode ?? null);
      startCooldown(r.resendAfter ?? 180);
      setStep("otp");
    } catch (e: any) {
      if (e.retryAfter) startCooldown(e.retryAfter);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{
        token: string;
        user: User;
        created: boolean;
        needsAdminApproval: boolean;
      }>("/api/auth/verify-otp", { phone, code, fullName: "" });

      setToken(r.token);

      if (r.created) {
        // مشتری تازه ساخته شد: اول نام و نام خانوادگی، بعد ورود به پنل
        setPending({ token: r.token, user: r.user });
        setFirstName("");
        setLastName("");
        setStep("profile");
        return;
      }

      setAuth(r.token, r.user);
      if (r.needsAdminApproval || r.user.status === "pending")
        router.replace(r.user.role === "operator" ? "/operator" : "/pending");
      else router.replace(r.user.role === "customer" ? customerDestination() : homeOf(r.user.role, r.user.permissions));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  /** ثبت نام و نام خانوادگی و ورود به پنل مشتری */
  const finishSignup = async () => {
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setError("نام و نام خانوادگی را کامل وارد کنید");
      return;
    }
    if (!pending) return;
    setLoading(true);
    setError("");
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`;
      const profile = await api.patch<User>("/api/users/me", { fullName });
      setAuth(pending.token, {
        ...pending.user,
        fullName: profile.fullName ?? fullName,
      });
      router.replace(customerDestination());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-layout login-experience">
      <header className="auth-header">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/afagh-logo.png"
            alt=""
            width={30}
            height={30}
            className="rounded-lg"
          />
          <span className="text-sm font-semibold">آفاق‌اپ</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-xs text-muted hover:text-ink">
            بازگشت به سایت
          </Link>
        </div>
      </header>
      <main className="auth-content">
        <section className="login-brand-panel hidden lg:flex">
          <span className="eyebrow">همراه کارهای اداری شما</span>
          <h2>
            یک کار کمتر،
            <br />
            <span>یک خیال آسوده‌تر.</span>
          </h2>
          <p>
            از اولین درخواست تا دریافت نتیجه، همهٔ جزئیات را در فضای کار خودتان
            ببینید. کافی است کار را شروع کنید.
          </p>
          <div className="login-brand-journey" aria-hidden="true">
            <span>
              <Icon name="briefcase" size={23} />
            </span>
            <i />
            <span>
              <Icon name="chat" size={23} />
            </span>
            <i />
            <span>
              <Icon name="check" size={23} />
            </span>
          </div>
          <div className="login-brand-checks">
            {[
              "هزینهٔ مشخص، پیش از شروع کار",
              "گفتگوی اختصاصی برای هر درخواست",
              "مدارک و نتیجه، در یک فضای مشخص",
            ].map((text) => (
              <div key={text}>
                <Icon name="check" size={17} />
                <span>{text}</span>
              </div>
            ))}
          </div>
        </section>
        <div className="auth-form">
          <div>
            <span className="login-form-symbol">
              {step === "phone" ? (
                <Image src="/afagh-logo.png" alt="" width={34} height={34} />
              ) : (
                <Icon name={step === "otp" || step === "password" ? "lock" : "check"} size={24} />
              )}
            </span>
            <div
              className="login-step-dots"
              aria-label={
                step === "phone"
                  ? "مرحلهٔ ورود شماره"
                  : step === "otp"
                    ? "مرحلهٔ تأیید شماره"
                    : step === "password" ? "مرحلهٔ ورود رمز عبور" : "مرحلهٔ تکمیل حساب"
              }
            >
              <span className="is-current" />
              <span className={step !== "phone" ? "is-current" : ""} />
              <span className={step === "profile" ? "is-current" : ""} />
            </div>
            <span className="badge border border-line bg-panel2 text-muted">
              {step === "phone"
                ? "ورود و ثبت‌نام"
                : step === "otp"
                  ? "تأیید شماره"
                  : step === "password" ? "ورود با رمز عبور" : "تکمیل حساب"}
            </span>
            <h1 className="mt-4 text-2xl font-semibold">
              {step === "phone"
                ? "به آفاق خوش آمدید"
                : step === "otp"
                  ? "کد تأیید را وارد کنید"
                  : step === "password" ? "رمز عبور را وارد کنید" : "کمی بیشتر با شما آشنا شویم"}
            </h1>
            <p className="mt-2 text-xs leading-7 text-muted">
              {step === "phone"
                ? "با شماره موبایل خود وارد فضای کار شوید."
                : step === "otp"
                  ? "کد پیامک‌شده را برای ادامه وارد کنید."
                  : step === "password" ? "با رمز حساب یا کد پیامکی وارد شوید." : "نام شما در گفتگوها و سفارش‌ها نمایش داده می‌شود."}
            </p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (loading) return;
              if (step === "phone" && phoneValid) handlePhoneSubmit();
              else if (step === "password" && password) loginWithPassword();
              else if (step === "otp" && code.length >= 5) verify();
              else if (step === "profile") finishSignup();
            }}
          >
            {/* ---------- شماره موبایل ---------- */}
            {step === "phone" && (
              <div className="space-y-4">
                <div>
                  <label className="field">
                    <span className="label">شماره موبایل</span>
                    <input
                      className="input text-center tracking-widest"
                      dir="ltr"
                      placeholder="۰۹۱۲ ۳۴۵ ۶۷۸۹"
                      maxLength={16}
                      required
                      pattern="09[0-9]{9}"
                      aria-describedby="phone-help"
                      type="tel"
                      autoComplete="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(mobileInput(e.target.value))}
                    />
                  </label>
                  <p
                    id="phone-help"
                    className="mt-2 text-[13px] leading-6 text-muted"
                  >
                    کد تأیید به این شماره پیامک می‌شود. اگر حساب ندارید، بعد از
                    تأیید شماره برایتان ساخته می‌شود.
                  </p>
                </div>
                {error && <Alert>{error}</Alert>}
                <button
                  className="btn-primary w-full !py-3"
                  disabled={loading || !phoneValid}
                  type="submit"
                >
                  {loading ? "در حال بررسی..." : "ادامه"}
                </button>
              </div>
            )}

            {/* ---------- رمز عبور مدیریت ---------- */}
            {step === "password" && (
              <div className="space-y-4">
                <div>
                  <label className="field">
                    <span className="label">رمز عبور حساب مدیریت ({phone})</span>
                    <input
                      className="input text-center tracking-widest"
                      dir="ltr"
                      type="password"
                      autoComplete="current-password"
                      autoFocus
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </label>
                  <p className="mt-2 text-[13px] leading-6 text-muted">
                    برای این شماره رمز عبور تنظیم شده است. می‌توانید با رمز وارد شوید یا در صورت تمایل کد پیامکی دریافت کنید.
                  </p>
                </div>
                {error && <Alert>{error}</Alert>}
                <button
                  className="btn-primary w-full !py-3"
                  disabled={loading || !password}
                  type="button"
                  onClick={loginWithPassword}
                >
                  {loading ? "در حال ورود..." : "ورود با رمز عبور"}
                </button>
                <button
                  className="btn-ghost w-full text-sm"
                  disabled={loading}
                  type="button"
                  onClick={() => sendOtp()}
                >
                  ارسال کد تایید پیامکی (OTP) به جای رمز
                </button>
                <button
                  className="w-full text-xs text-muted underline text-center block mt-2"
                  type="button"
                  onClick={() => {
                    setStep("phone");
                    setPassword("");
                    setError("");
                  }}
                >
                  تغییر شماره همراه
                </button>
              </div>
            )}

            {/* ---------- کد تایید ---------- */}
            {step === "otp" && (
              <div className="space-y-4">
                <div>
                  <label className="field">
                    <span className="label">
                      کد ۵ رقمی پیامک‌شده به {phone}
                    </span>
                    <input
                      className="input text-center text-2xl tracking-[0.5em]"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={5}
                      autoComplete="one-time-code"
                      autoFocus
                      value={code}
                      onChange={(e) =>
                        setCode(
                          normalizeDigits(e.target.value).replace(/\D/g, ""),
                        )
                      }
                    />
                  </label>
                  {devCode && (
                    <p className="mt-2 text-center text-xs text-warn">
                      کد ورود شما: {devCode}
                    </p>
                  )}
                </div>
                {error && <Alert>{error}</Alert>}
                <button
                  className="btn-primary w-full !py-3"
                  disabled={loading || code.length < 5}
                  type="submit"
                >
                  {loading ? "در حال بررسی..." : "تایید و ادامه"}
                </button>
                <button
                  type="button"
                  className="btn-quiet w-full"
                  disabled={loading || remainingSeconds > 0}
                  onClick={sendOtp}
                >
                  {loading
                    ? "در حال ارسال..."
                    : remainingSeconds > 0
                      ? `ارسال مجدد کد تا ${formatOtpCountdown(remainingSeconds)}`
                      : "ارسال مجدد کد"}
                </button>
                <button
                  type="button"
                  className="btn-quiet w-full"
                  onClick={() => {
                    setStep("phone");
                    setError("");
                  }}
                >
                  تغییر شماره
                </button>
              </div>
            )}

            {/* ---------- نام و نام خانوادگی (ثبت‌نام مشتری) ---------- */}
            {step === "profile" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold">ثبت‌نام انجام شد</h2>
                  <p className="text-[14px] leading-6 text-muted">
                    برای تکمیل پروفایل، نام و نام خانوادگی خود را وارد کنید.
                    شماره <b dir="ltr">{phone}</b> به حساب شما وصل شد.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="field">
                      <span className="label">نام</span>
                      <input
                        className="input"
                        placeholder="مثلا: علی"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="field">
                      <span className="label">نام خانوادگی</span>
                      <input
                        className="input"
                        placeholder="مثلا: رضایی"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
                {error && <Alert>{error}</Alert>}
                <button
                  className="btn-primary w-full !py-3"
                  disabled={
                    loading ||
                    firstName.trim().length < 2 ||
                    lastName.trim().length < 2
                  }
                  type="submit"
                >
                  {loading ? "در حال ثبت..." : "ثبت و ورود به پنل"}
                </button>
              </div>
            )}
          </form>

          {step === "phone" && (
            <p className="mt-6 text-center text-xs leading-6 text-muted">
              <Icon name="lock" size={13} className="inline-block ml-1" />
              برای ورود به رمز عبور نیاز ندارید. کد تأییدتان را در اختیار دیگران
              نگذارید.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
