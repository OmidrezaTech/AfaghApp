import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/api/client";
import { recheckSession, requestOtp, signOut, useSession, verifyOtp } from "@/auth/session";
import { asciiDigits, iranianPhone, number } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { Action, BrandMark, Copy, Field, Heading, Notice, Page, Panel, Skeleton, State } from "@/ui/native";

const credentials = z.object({
  phone: z.string().refine((value) => /^09\d{9}$/.test(iranianPhone(value)), "شماره همراه معتبر وارد کنید."),
  code: z.string(),
});

export function LoginScreen() {
  const router = useRouter();
  const status = useSession((state) => state.status);
  const available = useConnectivity((state) => state.available);
  const [submittedPhone, setSubmittedPhone] = useState("");
  const [challenge, setChallenge] = useState<{ resendAt: number; expiresAt: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useForm({ resolver: zodResolver(credentials), defaultValues: { phone: "", code: "" } });
  const seconds = Math.max(0, Math.ceil(((challenge?.resendAt ?? 0) - now) / 1000));
  const validity = Math.max(0, Math.ceil(((challenge?.expiresAt ?? 0) - now) / 1000));

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [challenge]);
  useEffect(() => {
    if (status === "verified" || status === "offline") router.replace("/account");
  }, [router, status]);

  async function send(phone: string) {
    setBusy(true);
    setError("");
    try {
      const response = await requestOtp(phone);
      if (!Number.isFinite(response.resendAfter) || response.resendAfter <= 0) throw new Error("پاسخ ارسال کد معتبر نیست.");
      const issuedAt = Date.now();
      setNow(issuedAt);
      setSubmittedPhone(phone);
      setChallenge({ resendAt: issuedAt + response.resendAfter * 1000, expiresAt: issuedAt + 120_000 });
      form.setValue("code", "");
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 429 && problem.retryAfter) {
        const attemptedAt = Date.now();
        const resendAt = attemptedAt + problem.retryAfter * 1000;
        setNow(attemptedAt);
        setSubmittedPhone(phone);
        setChallenge((previous) => ({ resendAt, expiresAt: previous?.expiresAt ?? 0 }));
      }
      setError(problem instanceof Error ? problem.message : "ارسال کد انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    const normalized = asciiDigits(code).trim();
    if (!/^\d{5}$/.test(normalized)) {
      form.setError("code", { message: "کد پنج‌رقمی پیامک را وارد کنید." });
      return;
    }
    setBusy(true);
    setError("");
    try {
      await verifyOtp(submittedPhone, normalized, "");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "ورود انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return <Page>
    <BrandMark />
    <Heading title="ورود به آفاق‌اپ" summary={submittedPhone ? "کد پیامک‌شده را وارد کنید." : "کد ورود به شماره همراه شما فرستاده می‌شود."} />
    {status === "expired" ? <Notice message="نشست پایان یافته است. دوباره وارد شوید." warning /> : null}
    {status === "blocked" ? <Notice message="دسترسی به حساب از سمت سرور محدود شده است." warning /> : null}
    {available === false ? <Notice message="برای ورود به اینترنت متصل شوید." warning /> : null}
    {error ? <Copy tone="danger" accessibilityLiveRegion="polite">{error}</Copy> : null}
    {submittedPhone ? <Panel>
      <Copy>شماره همراه {submittedPhone.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)] ?? digit)}</Copy>
      <Controller control={form.control} name="code" render={({ field }) => <Field label="کد تأیید" ltr
        value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
        keyboardType="number-pad" autoComplete="sms-otp" maxLength={5} editable={!busy} />} />
      {form.formState.errors.code ? <Copy tone="danger">{form.formState.errors.code.message}</Copy> : null}
      {validity > 0 ? <Copy variant="small" tone="muted">اعتبار تقریبی کد {number(validity)} ثانیه</Copy> : null}
      <Action label="تأیید و ورود" disabled={available === false} pending={busy} onPress={() => void confirm(form.getValues("code"))} />
      <Action label={seconds ? "ارسال دوباره تا " + number(seconds) + " ثانیه" : "ارسال دوباره کد"} disabled={!!seconds || busy || available === false}
        variant="secondary" onPress={() => void send(submittedPhone)} />
      <Action label="تغییر شماره" variant="secondary" disabled={busy} onPress={() => { setSubmittedPhone(""); setChallenge(null); setError(""); }} />
    </Panel> : <Panel>
      <Controller control={form.control} name="phone" render={({ field }) => <Field label="شماره همراه" ltr placeholder="09xxxxxxxxx"
        value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
        keyboardType="phone-pad" autoComplete="tel" maxLength={18} editable={!busy} />} />
      {form.formState.errors.phone ? <Copy tone="danger">{form.formState.errors.phone.message}</Copy> : null}
      <Action label="دریافت کد ورود" icon="arrow-back-outline" disabled={available === false} pending={busy}
        onPress={() => void form.handleSubmit(({ phone }) => send(iranianPhone(phone)))()} />
    </Panel>}
    <Action label="مشاهدهٔ خدمات" variant="secondary" onPress={() => router.replace("/services")} />
  </Page>;
}

export function PendingScreen() {
  const router = useRouter();
  const { status, user } = useSession();
  useEffect(() => {
    if (user?.status === "active") router.replace("/account");
  }, [router, user?.status]);

  return <Page>
    {status === "loading" ? <Skeleton /> : <State title={user?.status === "rejected" ? "درخواست تأیید نشد" : user ? "حساب در حال بررسی است" : "وضعیت حساب در دسترس نیست"}
      description={user ? "وضعیت را دوباره از سرور بررسی کنید." : "برای مشاهده وضعیت، وارد حساب شوید."}
      retry={user ? () => void recheckSession() : undefined} />}
    <Action label={user ? "خروج از حساب" : "ورود"} variant="secondary" onPress={() => {
      if (user) void signOut().then(() => router.replace("/login")).catch(() => undefined);
      else router.replace("/login");
    }} />
  </Page>;
}
