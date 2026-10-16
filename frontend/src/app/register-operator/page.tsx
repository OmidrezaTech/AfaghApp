"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { Suspense, useState } from "react";
import { api, getToken, setToken } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { Alert, Spinner } from "@/components/ui";
import type { User } from "@/lib/types";
import {
  formatOtpCountdown,
  normalizeDigits,
  useOtpResendCooldown,
} from "@/lib/useOtpResendCooldown";

/**
 * ثبت‌نام اپراتور/موسسه:
 * - اطلاعات شخصی: نام، کد ملی، آدرس، کد پستی
 * - مدارک اجباری: اجاره‌نامه/سند مالکیت + کارت ملی + مدارک فنی (چند فایل دینامیک)
 * - امکان ثبت به‌عنوان موسسه با نام
 */
function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const setAuth = useAuth((s) => s.setAuth);

  const [phone, setPhone] = useState(normalizeDigits(params.get("phone") ?? ""));
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [step, setStep] = useState<"phone" | "otp" | "form">("phone");

  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");

  const [ownershipDoc, setOwnershipDoc] = useState<File | null>(null);
  const [nationalCard, setNationalCard] = useState<File | null>(null);
  const [technicalDocs, setTechnicalDocs] = useState<File[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { remainingSeconds, startCooldown } = useOtpResendCooldown(phone);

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
      // فقط اعتبارسنجی کد - کاربر ساخته نمی‌شود (verify-otp کاربر جدید را می‌سازد و توکن می‌دهد)
      const r = await api.post<{ token: string; user: User }>(
        "/api/auth/verify-otp",
        { phone, code, fullName: fullName || "اپراتور " + phone.slice(-4) },
      );
      setToken(r.token);
      setStep("form");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    setError("");
    if (!fullName.trim()) return setError("نام و نام خانوادگی الزامی است");
    if (!/^\d{10}$/.test(nationalId.trim()))
      return setError("کد ملی باید ۱۰ رقم باشد");
    if (!address.trim()) return setError("آدرس الزامی است");
    if (!/^\d{4,}$/.test(postalCode.trim()))
      return setError("کد پستی معتبر وارد کنید");
    if (!ownershipDoc) return setError("اجاره‌نامه یا سند مالکیت الزامی است");
    if (!nationalCard) return setError("تصویر کارت ملی الزامی است");
    if (technicalDocs.length === 0)
      return setError("حداقل یک مدرک فنی/سابقه کار الزامی است");

    setLoading(true);
    try {
      const form = new FormData();
      form.append("otpToken", getToken() ?? "");
      form.append("fullName", fullName);
      form.append("nationalId", nationalId);
      form.append("address", address);
      form.append("postalCode", postalCode);
      form.append("ownershipDoc", ownershipDoc);
      form.append("nationalCard", nationalCard);
      technicalDocs.forEach((f) => form.append("technicalDocs", f));

      const r = await api.postForm<{ token: string; user: User }>(
        "/api/auth/register-operator",
        form,
      );
      setToken(r.token);
      setAuth(r.token, r.user);
      router.replace("/operator");
    } catch (e: any) {
      setError(e.message);
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <Image
          src="/afagh-logo.png"
          alt="آفاق‌اپ"
          width={44}
          height={44}
          className="rounded-xl"
        />
        <div>
          <h1 className="page-title ">ثبت‌نام اپراتور</h1>
          <p className="text-xs text-muted">
            پس از بررسی مدارک توسط ادمین، حساب شما فعال می‌شود
          </p>
        </div>
      </div>

      {/* گام ۱: شماره */}
      {step === "phone" && (
        <div className="card space-y-4 p-5">
          <div>
            <label className="field">
              <span className="label">شماره موبایل</span>
              <input
                className="input text-center tracking-widest"
                dir="ltr"
                placeholder="09xxxxxxxxx"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(normalizeDigits(e.target.value))}
              />
            </label>
          </div>
          {error && <Alert>{error}</Alert>}
          <button
            className="btn-primary w-full"
            disabled={loading || phone.length < 10}
            onClick={sendOtp}
          >
            {loading ? "در حال ارسال..." : "دریافت کد تایید"}
          </button>
        </div>
      )}

      {/* گام ۲: کد */}
      {step === "otp" && (
        <div className="card space-y-4 p-5">
          <div>
            <label className="field">
              <span className="label">کد ۵ رقمی پیامک‌شده به {phone}</span>
              <input
                className="input text-center text-2xl tracking-[0.5em]"
                dir="ltr"
                inputMode="numeric"
                maxLength={5}
                value={code}
                onChange={(e) => setCode(normalizeDigits(e.target.value).replace(/\D/g, ""))}
              />
            </label>
            {devCode && (
              <p className="mt-2 text-xs text-warn">کد تست: {devCode}</p>
            )}
          </div>
          {error && <Alert>{error}</Alert>}
          <button
            className="btn-primary w-full"
            disabled={loading || code.length < 5}
            onClick={verify}
          >
            تایید و ادامه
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
        </div>
      )}

      {/* گام ۳: فرم ثبت‌نام */}
      {step === "form" && (
        <div className="space-y-4">
          <div className="card space-y-4 p-5">
            <h2 className="text-sm font-bold text-muted">۱) اطلاعات شخصی</h2>
            <div>
              <label className="field">
                <span className="label">نام و نام خانوادگی *</span>
                <input
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </label>
            </div>
            <div>
              <label className="field">
                <span className="label">شماره ملی *</span>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={10}
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                />
              </label>
            </div>
            <div>
              <label className="field">
                <span className="label">آدرس *</span>
                <textarea
                  className="input min-h-[80px]"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            </div>
            <div>
              <label className="field">
                <span className="label">کد پستی *</span>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <h2 className="text-sm font-bold text-muted">
              ۲) مدارک (همه اجباری)
            </h2>

            <FileField
              label="اجاره‌نامه یا سند مالکیت *"
              file={ownershipDoc}
              onFile={setOwnershipDoc}
            />
            <FileField
              label="کارت ملی *"
              file={nationalCard}
              onFile={setNationalCard}
            />

            <div>
              <label className="label">
                مدارک فنی / سابقه کار * (می‌توانید چند فایل اضافه کنید)
              </label>
              <div className="space-y-2">
                {technicalDocs.map((f, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-sm"
                  >
                    <span className="truncate">{f.name}</span>
                    <button
                      className="text-danger"
                      onClick={() =>
                        setTechnicalDocs(
                          technicalDocs.filter((_, j) => j !== i),
                        )
                      }
                    >
                      حذف
                    </button>
                  </div>
                ))}
                <label className="btn-ghost w-full cursor-pointer">
                  افزودن فایل
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setTechnicalDocs([...technicalDocs, f]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {error && <Alert>{error}</Alert>}
          <p className="rounded-xl bg-panel2 p-3 text-[11px] leading-5 text-muted">
            برای تاسیس موسسه، پس از فعال‌سازی حساب از بخش «مدیریت موسسه من» در
            پروفایل اقدام کنید.
          </p>
          <button
            className="btn-primary w-full !py-3"
            disabled={loading}
            onClick={submit}
          >
            {loading ? "در حال ثبت..." : "ارسال برای تایید ادمین"}
          </button>
        </div>
      )}
    </div>
  );
}

function FileField({
  label,
  file,
  onFile,
}: {
  label: string;
  file: File | null;
  onFile: (f: File | null) => void;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <label className="btn-ghost w-full cursor-pointer">
        {file ? file.name : "انتخاب فایل"}
        <input
          type="file"
          accept="image/*,.pdf"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );
}

export default function RegisterOperatorPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <RegisterForm />
    </Suspense>
  );
}
