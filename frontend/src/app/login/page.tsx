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
 * اپراتور/موسسه با شماره‌ای که ثبت‌نام نکرده، به صفحه ثبت‌نام اپراتور هدایت می‌شود.
 */
export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuth((s) => s.setAuth);

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const sendOtp = async () => {
    setError("");
    setLoading(true);
    try {
      const r = await api.post<{ ok: boolean; devCode?: string }>(
        "/api/auth/request-otp",
        { phone }
      );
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
      // ارسال بدون نقش - نقش در سرور تشخیص داده می‌شود
      const r = await api.post<{
        token: string;
        user: User;
        created: boolean;
        needsAdminApproval: boolean;
      }>("/api/auth/verify-otp", { phone, code, fullName: "" });

      if (r.created) {
        // شماره جدید است: اگر واقعاً مشتری بود لاگین می‌شود؛ برای اپراتور باید ثبت‌نام کند
        setToken(r.token);
        try {
          sessionStorage.setItem("afagh_signup_phone", phone);
        } catch {}
        router.replace(`/register-operator?phone=${encodeURIComponent(phone)}`);
        return;
      }

      setToken(r.token);
      setAuth(r.token, r.user);
      if (r.needsAdminApproval || r.user.status === "pending") router.replace("/pending");
      else router.replace(homeOf(r.user.role));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const homeOf = (role: string) =>
    ({
      customer: "/app",
      operator: "/operator",
      institute_manager: "/institute",
      support: "/support",
      admin: "/admin",
    }[role] ?? "/app");

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <Image src="/afagh-logo.png" alt="آفاق‌اپ" width={72} height={72} className="rounded-2xl" priority />
        <h1 className="text-2xl font-black">آفاق‌اپ</h1>
        <p className="text-sm text-muted">پلتفرم خدمات اداری با پرداخت امن</p>
      </div>

      <div className="card p-5">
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
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button className="btn-primary w-full" disabled={loading || phone.length < 10} onClick={sendOtp}>
              {loading ? "در حال ارسال..." : "دریافت کد تایید"}
            </button>
            <Link
              href={`/register-operator?phone=${encodeURIComponent(phone)}`}
              className="block text-center text-sm text-brand underline"
            >
              می‌خواهم اپراتور شوم (ثبت‌نام اپراتور)
            </Link>
          </div>
        )}

        {step === "otp" && (
          <div className="space-y-4">
            <div>
              <label className="label">کد ۵ رقمی پیامک‌شده به {phone}</label>
              <input
                className="input text-center text-2xl tracking-[0.5em]"
                dir="ltr"
                inputMode="numeric"
                maxLength={5}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {devCode && (
                <p className="mt-2 text-center text-xs text-warn">کد تست (حالت نمایشی): {devCode}</p>
              )}
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <button className="btn-primary w-full" disabled={loading || code.length < 5} onClick={verify}>
              ورود
            </button>
            <button className="btn-ghost w-full" onClick={() => setStep("phone")}>
              تغییر شماره
            </button>
          </div>
        )}
      </div>

      {step === "phone" && (
        <p className="mt-6 text-center text-xs leading-6 text-muted">
          با ورود، <span className="text-brand">قوانین آفاق‌اپ</span> را می‌پذیرید.
          چت‌های شما غیرقابل حذف و تحت نظارت پشتیبانی است.
        </p>
      )}
    </div>
  );
}
