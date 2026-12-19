import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { z } from "zod";
import { ApiError } from "@/api/client";
import { afterLogin } from "@/auth/continuation";
import { recheckSession, requestOtp, signOut, useSession, verifyOtp } from "@/auth/session";
import { asciiDigits, iranianPhone, number } from "@/core/format";
import { useConnectivity } from "@/core/network";
import { fonts, useColors } from "@/design-system/theme";
import { Action, BrandMark, Copy, Field, Notice, Page, Skeleton, State } from "@/ui/native";

const credentials = z.object({
  phone: z.string().refine((value) => /^09\d{9}$/.test(iranianPhone(value)), "شماره همراه معتبر وارد کنید."),
  code: z.string(),
});

const steps = [
  { badge: "ورود و ثبت‌نام", title: "به آفاق خوش آمدید", summary: "با شماره موبایل خود وارد فضای کار شوید." },
  { badge: "تأیید شماره", title: "کد تأیید را وارد کنید", summary: "کد پیامک‌شده را برای ادامه وارد کنید." },
] as const;

function LoginFrame({ step, children }: { step: 0 | 1; children: ReactNode }) {
  const colors = useColors();
  const { badge, title, summary } = steps[step];
  return <SafeAreaView style={[authStyles.container, { backgroundColor: colors.background }]}>
    <View style={authStyles.topbar}>
      <View style={authStyles.wordmark}><BrandMark size={30} /><Copy style={authStyles.titleSmall}>آفاق‌اپ</Copy></View>
    </View>
    <ScrollView style={authStyles.container} keyboardShouldPersistTaps="handled" contentContainerStyle={authStyles.scroll}>
      <View style={[authStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={authStyles.start}>
          {step === 0 ? <BrandMark /> : <View style={[authStyles.stepIcon, { borderColor: colors.border }]}>
            <Ionicons name={step === 1 ? "lock-closed-outline" : "checkmark-outline"} size={23} color={colors.brand} />
          </View>}
          <View style={authStyles.progress} accessibilityLabel={`مرحلهٔ ${number(step + 1)} از ۲`}>
            {steps.map((entry, index) => <View key={entry.badge} style={[authStyles.bar, { backgroundColor: index <= step ? colors.brand : colors.border }]} />)}
          </View>
          <View style={[authStyles.badge, { borderColor: colors.border, backgroundColor: colors.alt }]}>
            <Copy variant="small" tone="muted" style={authStyles.badgeText}>{badge}</Copy>
          </View>
        </View>
        <View style={authStyles.intro}>
          <Copy variant="title" accessibilityRole="header">{title}</Copy>
          <Copy variant="small" tone="muted">{summary}</Copy>
        </View>
        {children}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function AuthLink({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={authStyles.link}>
    <Copy variant="small" tone="muted" style={disabled && authStyles.disabledLink}>{label}</Copy>
  </Pressable>;
}

export function LoginScreen() {
  const router = useRouter();
  const { service, item, order } = useLocalSearchParams<{ service?: string; item?: string; order?: string }>();
  const status = useSession((state) => state.status);
  const user = useSession((state) => state.user);
  const available = useConnectivity((state) => state.available);
  const [submittedPhone, setSubmittedPhone] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const form = useForm({ resolver: zodResolver(credentials), defaultValues: { phone: "", code: "" } });
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const countingDown = seconds > 0;
  const phoneInput = useWatch({ control: form.control, name: "phone" });
  const codeInput = useWatch({ control: form.control, name: "code" });
  const phoneValid = /^09\d{9}$/.test(iranianPhone(phoneInput));
  const codeValid = /^\d{5}$/.test(asciiDigits(codeInput).trim());

  useEffect(() => {
    if (!countingDown) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [countingDown]);
  useEffect(() => {
    if (!busy && user && (status === "verified" || status === "offline")) {
      Keyboard.dismiss();
      router.replace(afterLogin(user, { service, item, order }));
    }
  }, [router, status, user, service, item, order, busy]);

  const { resetField } = form;
  const changeNumber = useCallback(() => {
    setSubmittedPhone("");
    setResendAt(0);
    setError("");
    resetField("code");
  }, [resetField]);

  useFocusEffect(useCallback(() => {
    if (!submittedPhone) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!inFlight.current) changeNumber();
      return true;
    });
    return () => back.remove();
  }, [changeNumber, submittedPhone]));

  async function send(phone: string) {
    if (inFlight.current || available === false) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await requestOtp(phone);
      if (!Number.isFinite(response.resendAfter) || response.resendAfter <= 0) throw new Error("پاسخ ارسال کد معتبر نیست.");
      const issuedAt = Date.now();
      setNow(issuedAt);
      setSubmittedPhone(phone);
      setResendAt(issuedAt + response.resendAfter * 1000);
      resetField("code");
      Keyboard.dismiss();
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 429 && problem.retryAfter) {
        const attemptedAt = Date.now();
        const resendAt = attemptedAt + problem.retryAfter * 1000;
        setNow(attemptedAt);
        setSubmittedPhone(phone);
        setResendAt(resendAt);
      }
      setError(problem instanceof Error ? problem.message : "ارسال کد انجام نشد.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    if (inFlight.current || !submittedPhone || available === false) return;
    const normalized = asciiDigits(code).trim();
    if (!/^\d{5}$/.test(normalized)) {
      form.setError("code", { message: "کد پنج‌رقمی پیامک را وارد کنید." });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    form.clearErrors("code");
    setError("");
    try {
      await verifyOtp(submittedPhone, normalized, "");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "ورود انجام نشد.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const step = submittedPhone ? 1 : 0;
  const colors = useColors();
  return <LoginFrame step={step}>
    {status === "expired" ? <Notice message="نشست پایان یافته است. دوباره وارد شوید." warning /> : null}
    {status === "blocked" ? <Notice message="دسترسی به حساب از سمت سرور محدود شده است." warning /> : null}
    {available === false ? <Notice message="برای ورود به اینترنت متصل شوید." warning /> : null}
    {error ? <Copy tone="danger" accessibilityLiveRegion="polite">{error}</Copy> : null}
    {step === 1 ? <View style={authStyles.fields}>
      <Controller control={form.control} name="code" render={({ field }) => <Field label="کد تأیید" displayLabel={`کد ۵ رقمی پیامک‌شده به ${submittedPhone}`} ltr style={authStyles.otpInput}
        value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
        keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={5}
        returnKeyType="done" editable={!busy} onSubmitEditing={() => void confirm(form.getValues("code"))} />} />
      {form.formState.errors.code ? <Copy tone="danger">{form.formState.errors.code.message}</Copy> : null}
      <Action label="تأیید و ادامه" disabled={!codeValid || available === false} pending={busy} onPress={() => void confirm(form.getValues("code"))} />
      <AuthLink label={seconds ? `ارسال مجدد کد تا ${number(Math.floor(seconds / 60))}:${number(seconds % 60).padStart(2, "۰")}` : "ارسال مجدد کد"}
        disabled={!!seconds || busy || available === false} onPress={() => void send(submittedPhone)} />
      <AuthLink label="تغییر شماره" disabled={busy} onPress={changeNumber} />
    </View> : <View style={authStyles.fields}>
      <Controller control={form.control} name="phone" render={({ field }) => <Field label="شماره همراه" displayLabel="شماره موبایل" ltr placeholder="۰۹۱۲ ۳۴۵ ۶۷۸۹" style={authStyles.otpInput}
        value={field.value} onChangeText={field.onChange} onBlur={field.onBlur}
        keyboardType="phone-pad" autoComplete="tel" maxLength={18} editable={!busy} />} />
      {form.formState.errors.phone ? <Copy tone="danger">{form.formState.errors.phone.message}</Copy> : null}
      <Copy variant="small" tone="muted">کد تأیید به این شماره پیامک می‌شود. اگر حساب ندارید، بعد از تأیید شماره برایتان ساخته می‌شود.</Copy>
      <Action label="دریافت کد تأیید" disabled={!phoneValid || available === false} pending={busy}
        onPress={() => void form.handleSubmit(({ phone }) => send(iranianPhone(phone)))()} />
      <Copy variant="small" tone="muted" style={authStyles.safety}>
        <Ionicons name="lock-closed-outline" size={12} color={colors.muted} />{"  "}
        برای ورود به رمز عبور نیاز ندارید. کد تأییدتان را در اختیار دیگران نگذارید.
      </Copy>
    </View>}
  </LoginFrame>;
}

const authStyles = StyleSheet.create({
  container: { flex: 1, direction: "rtl" },
  topbar: { minHeight: 68, paddingHorizontal: 20, direction: "rtl", flexDirection: "row", alignItems: "center" },
  wordmark: { direction: "rtl", flexDirection: "row", alignItems: "center", gap: 9 },
  titleSmall: { fontFamily: fonts.strong },
  scroll: { direction: "rtl", paddingHorizontal: 22, paddingTop: 36, paddingBottom: 36 },
  card: { direction: "rtl", width: "100%", maxWidth: 430, alignSelf: "center", padding: 22, paddingTop: 24, paddingBottom: 28, borderRadius: 22, borderWidth: 1, gap: 16 },
  start: { direction: "rtl", alignItems: "flex-start", gap: 24 },
  progress: { direction: "rtl", flexDirection: "row", gap: 6 },
  bar: { height: 4, width: 27, borderRadius: 3 },
  stepIcon: { width: 52, height: 52, borderWidth: 1, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  badge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 10, lineHeight: 18 },
  intro: { gap: 8, marginBottom: 9 },
  fields: { gap: 12 },
  otpInput: { minHeight: 54, textAlign: "center" },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  disabledLink: { opacity: 0.53 },
  safety: { textAlign: "center", marginTop: 12 },
});

export function PendingScreen() {
  const router = useRouter();
  const { status, user } = useSession();
  useEffect(() => {
    if (user?.status === "active") router.replace(afterLogin(user, {}));
    if (!user && status !== "loading") router.replace("/login");
  }, [router, status, user]);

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
