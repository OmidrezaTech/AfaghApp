"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/lib/store";
import type { User } from "@/lib/types";
import Icon from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";
import { Alert } from "@/components/ui";
import {
  formatOtpCountdown,
  normalizeDigits,
  useOtpResendCooldown,
} from "@/lib/useOtpResendCooldown";

/**
 * ورود بدون انتخاب نقش — سیستم خودش تشخیص می‌دهد کاربر چه نقشی دارد.
 * شماره جدید = مشتری؛ بعد از تایید کد، نام و نام خانوادگی پرسیده می‌شود و مستقیم وارد پنل می‌شود.
 * اپراتور/موسسه از صفحه ثبت‌نام اپراتور اقدام می‌کند.
 */
export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuth((s) => s.setAuth);

  const [step, setStep] = useState<"phone" | "otp" | "profile">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pending, setPending] = useState<{ token: string; user: User } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { remainingSeconds, startCooldown } = useOtpResendCooldown(phone);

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

  const sendOtp = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{
        ok: boolean;
        devCode?: string;
        resendAfter?: number;
      }>(
        "/api/auth/request-otp",
        { phone },
      );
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
      else router.replace(homeOf(r.user.role, r.user.permissions));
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
      router.replace("/app");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-layout">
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
          <ThemeToggle compact />
        </div>
      </header>
      <main className="auth-content">
        <section className="hidden border-l border-line py-12 pl-14 lg:block">
          <span className="eyebrow">فضای کار شما، ساده‌تر</span>
          <h2 className="mt-5 text-3xl font-semibold leading-[1.7]">
            درخواست خدمات اداری را
            <br />
            آنلاین و مرحله‌به‌مرحله پیگیری کنید.
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-8 text-muted">
            خدمت را انتخاب کنید، فاکتور را پیش از شروع کار ببینید و پیام‌های
            مربوط به سفارش را در حساب کاربری‌تان دنبال کنید.
          </p>
          <div className="mt-10 space-y-5">
            {[
              {
                icon: "chat",
                title: "ارتباط مستقیم",
                body: "گفتگوی اختصاصی برای هر سفارش",
              },
              {
                icon: "lock",
                title: "هزینه مشخص پیش از شروع",
                body: "فاکتور را پیش از پرداخت بررسی کنید",
              },
              {
                icon: "archive",
                title: "مدارک در دسترس",
                body: "ارسال دوباره بدون آپلود مجدد",
              },
            ].map((item) => (
              <div key={item.title} className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted">
                  <Icon name={item.icon} size={17} />
                </span>
                <div>
                  <h3 className="text-xs font-medium">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <div className="auth-form">
          <div>
            <span className="badge border border-line bg-panel2 text-muted">
              {step === "phone"
                ? "ورود و ثبت‌نام"
                : step === "otp"
                  ? "تأیید شماره"
                  : "تکمیل حساب"}
            </span>
            <h1 className="mt-4 text-2xl font-semibold">
              {step === "phone"
                ? "به آفاق خوش آمدید"
                : step === "otp"
                  ? "کد تأیید را وارد کنید"
                  : "کمی بیشتر با شما آشنا شویم"}
            </h1>
            <p className="mt-2 text-xs leading-7 text-muted">
              {step === "phone"
                ? "با شماره موبایل خود وارد فضای کار شوید."
                : step === "otp"
                  ? "کد پیامک‌شده را برای ادامه وارد کنید."
                  : "نام شما در گفتگوها و سفارش‌ها نمایش داده می‌شود."}
            </p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (loading) return;
              if (step === "phone" && phone.length >= 10) sendOtp();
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
                      placeholder="09xxxxxxxxx"
                      type="tel"
                      autoComplete="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(normalizeDigits(e.target.value))}
                    />
                  </label>
                  <p className="mt-1.5 text-[11px] leading-6 text-muted">
                    شماره جدید به‌عنوان <b className="text-ink">مشتری</b> ثبت
                    می‌شود و بعد از تایید کد، نام و نام خانوادگی‌تان را
                    می‌پرسیم.
                  </p>
                </div>
                {error && <Alert>{error}</Alert>}
                <button
                  className="btn-primary w-full !py-3"
                  disabled={loading || phone.length < 10}
                  type="submit"
                >
                  {loading ? "در حال ارسال..." : "دریافت کد تایید"}
                </button>
                <div className="divider" />
                <Link
                  href={`/register-operator?phone=${encodeURIComponent(phone)}`}
                  className="flex items-center justify-center gap-1.5 text-sm font-bold text-accent hover:underline"
                >
                  می‌خواهم اپراتور شوم
                  <span className="text-[11px] font-medium text-muted">
                    (ثبت‌نام اپراتور)
                  </span>
                </Link>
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
                      onChange={(e) => setCode(normalizeDigits(e.target.value).replace(/\D/g, ""))}
                    />
                  </label>
                  {devCode && (
                    <p className="mt-2 text-center text-xs text-warn">
                      کد تست (حالت نمایشی): {devCode}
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
                  <p className="text-[12px] leading-6 text-muted">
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
                <p className="text-center text-[11px] text-muted">
                  اگر اپراتور هستید، بعداً می‌توانید از{" "}
                  <Link
                    href={`/register-operator?phone=${encodeURIComponent(phone)}`}
                    className="text-accent underline"
                  >
                    ثبت‌نام اپراتور
                  </Link>{" "}
                  استفاده کنید.
                </p>
              </div>
            )}
          </form>

          {step === "phone" && (
            <p className="mt-6 text-center text-xs leading-6 text-muted">
              با ورود، <span className="text-accent">قوانین آفاق‌اپ</span> را
              می‌پذیرید. پیام‌ها و فایل‌های هر سفارش را در صفحه همان سفارش ببینید.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
