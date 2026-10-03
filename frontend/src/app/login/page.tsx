"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/lib/store";
import type { User } from "@/lib/types";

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
  const [pending, setPending] = useState<{ token: string; user: User } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const homeOf = (role: string) =>
    ({
      customer: "/app",
      operator: "/operator",
      institute_manager: "/institute",
      support: "/support",
      admin: "/admin",
    }[role] ?? "/app");

  const sendOtp = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{ ok: boolean; devCode?: string }>("/api/auth/request-otp", { phone });
      setDevCode(r.devCode ?? null);
      setStep("otp");
    } catch (e: any) {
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
      if (r.needsAdminApproval || r.user.status === "pending") router.replace("/pending");
      else router.replace(homeOf(r.user.role));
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
      setAuth(pending.token, { ...pending.user, fullName: profile.fullName ?? fullName });
      router.replace("/app");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={64} height={64} className="rounded-2xl" priority />
        <h1 className="text-2xl font-black">آفاق‌اپ</h1>
        <p className="text-sm text-muted">پلتفرم خدمات اداری با پرداخت امن</p>
      </div>

      <div className="card p-5">
        {/* ---------- شماره موبایل ---------- */}
        {step === "phone" && (
          <div className="space-y-4">
            <div>
              <label className="label">شماره موبایل</label>
              <input
                className="input text-center tracking-widest"
                dir="ltr"
                placeholder="09xxxxxxxxx"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="mt-1.5 text-[11px] leading-6 text-muted">
                شماره جدید به‌عنوان <b className="text-ink">مشتری</b> ثبت می‌شود و بعد از تایید کد، نام و نام
                خانوادگی‌تان را می‌پرسیم.
              </p>
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button className="btn-primary w-full !py-3" disabled={loading || phone.length < 10} onClick={sendOtp}>
              {loading ? "در حال ارسال..." : "دریافت کد تایید"}
            </button>
            <div className="divider" />
            <Link
              href={`/register-operator?phone=${encodeURIComponent(phone)}`}
              className="flex items-center justify-center gap-1.5 text-sm font-bold text-accent hover:underline"
            >
              می‌خواهم اپراتور شوم
              <span className="text-[11px] font-medium text-muted">(ثبت‌نام اپراتور)</span>
            </Link>
          </div>
        )}

        {/* ---------- کد تایید ---------- */}
        {step === "otp" && (
          <div className="space-y-4">
            <div>
              <label className="label">کد ۵ رقمی پیامک‌شده به {phone}</label>
              <input
                className="input text-center text-2xl tracking-[0.5em]"
                dir="ltr"
                inputMode="numeric"
                maxLength={5}
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {devCode && (
                <p className="mt-2 text-center text-xs text-warn">کد تست (حالت نمایشی): {devCode}</p>
              )}
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button className="btn-primary w-full !py-3" disabled={loading || code.length < 5} onClick={verify}>
              {loading ? "در حال بررسی..." : "تایید و ادامه"}
            </button>
            <button
              className="btn-ghost w-full"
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
              <h2 className="text-base font-black">ثبت‌نام انجام شد</h2>
              <p className="text-[12px] leading-6 text-muted">
                برای تکمیل پروفایل، نام و نام خانوادگی خود را وارد کنید. شماره <b dir="ltr">{phone}</b> به
                حساب شما وصل شد.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">نام</label>
                <input
                  className="input"
                  placeholder="مثلا: علی"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
              <div>
                <label className="label">نام خانوادگی</label>
                <input
                  className="input"
                  placeholder="مثلا: رضایی"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button
              className="btn-primary w-full !py-3"
              disabled={loading || firstName.trim().length < 2 || lastName.trim().length < 2}
              onClick={finishSignup}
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
      </div>

      {step === "phone" && (
        <p className="mt-6 text-center text-xs leading-6 text-muted">
          با ورود، <span className="text-accent">قوانین آفاق‌اپ</span> را می‌پذیرید.
          چت‌های شما غیرقابل حذف و تحت نظارت پشتیبانی است.
        </p>
      )}
    </div>
  );
}
