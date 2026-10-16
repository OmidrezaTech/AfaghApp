"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { notify } from "@/lib/toast";
import Icon from "@/components/Icon";

type InstallPromptEvent = NonNullable<Window["afaghInstallPrompt"]>;

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + padding);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export default function BrowserAppControls({ showLabels = false }: { showLabels?: boolean }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    if ("Notification" in window) setPermission(Notification.permission);
    setInstallPrompt(window.afaghInstallPrompt ?? null);
    const onInstall = () => setInstallPrompt(window.afaghInstallPrompt ?? null);
    window.addEventListener("afagh:install-prompt", onInstall);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(async (registration) => {
          const subscription = await registration.pushManager.getSubscription();
          if (
            subscription &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            await api.post(
              "/api/notifications/push-subscriptions",
              subscription.toJSON(),
            );
            setEnabled(true);
          }
        })
        .catch(() => {
          setMessage("ثبت اعلان مرورگر ممکن نشد؛ اتصال امن سایت را بررسی کنید.");
          notify("ثبت اعلان مرورگر ناموفق بود", "اتصال امن سایت را بررسی کنید.", "warn");
        });
    }
    return () => {
      window.removeEventListener("afagh:install-prompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    setMessage("");
    if (!installPrompt) {
      const instructions = /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? "برای نصب در iPhone یا iPad، از منوی اشتراک‌گذاری مرورگر «افزودن به صفحه اصلی» را بزنید."
        : "از منوی مرورگر گزینهٔ «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را انتخاب کنید.";
      setMessage(instructions);
      notify("نصب آفاق‌اپ", instructions);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setMessage("آفاق‌اپ به برنامه‌های شما اضافه شد.");
      notify("نصب آفاق‌اپ", "برنامه به دستگاه شما اضافه شد.", "success");
    }
    window.afaghInstallPrompt = undefined;
    setInstallPrompt(null);
  };

  const enableNotifications = async () => {
    setMessage("");
    if (permission === "denied") {
      const instructions = "اجازهٔ اعلان این سایت از تنظیمات مرورگر بسته شده است؛ دسترسی اعلان آفاق‌اپ را از تنظیمات سایت فعال کنید.";
      setMessage(instructions);
      notify("اجازهٔ اعلان مسدود است", instructions, "warn");
      return;
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setPermission("unsupported");
        setMessage("این مرورگر اعلان‌های برنامه را پشتیبانی نمی‌کند.");
        notify("اعلان مرورگر", "این مرورگر اعلان‌های برنامه را پشتیبانی نمی‌کند.", "warn");
      return;
    }
    setBusy(true);
    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        setMessage("اجازهٔ اعلان داده نشد؛ می‌توانید آن را از تنظیمات مرورگر فعال کنید.");
        notify("اجازهٔ اعلان لازم است", "اعلان‌ها را از تنظیمات مرورگر فعال کنید.", "warn");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const config = await api.get<{ enabled: boolean; publicKey: string }>(
        "/api/notifications/push-config",
      );
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(config.publicKey),
        }));
      await api.post("/api/notifications/push-subscriptions", subscription.toJSON());
      setEnabled(true);
      setMessage("اعلان‌های آفاق‌اپ در این مرورگر فعال شد.");
      notify("اعلان‌ها فعال شد", "از این پس اعلان‌های مهم آفاق‌اپ به شما می‌رسد.", "success");
    } catch (error: any) {
      setMessage(error?.message || "فعال‌سازی اعلان‌ها انجام نشد.");
      notify("فعال‌سازی اعلان ناموفق بود", error?.message || "دوباره تلاش کنید.", "danger");
    } finally {
      setBusy(false);
    }
  };

  const disableNotifications = async () => {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api.del("/api/notifications/push-subscriptions", {
          endpoint: subscription.endpoint,
        });
        await subscription.unsubscribe();
      }
      setEnabled(false);
      setMessage("اعلان‌های آفاق‌اپ برای این مرورگر خاموش شد.");
      notify("اعلان‌ها خاموش شد", "اعلان‌های این مرورگر غیرفعال شد.");
    } catch (error: any) {
      setMessage(error?.message || "خاموش‌کردن اعلان‌ها انجام نشد.");
      notify("خاموش‌کردن اعلان ناموفق بود", error?.message || "دوباره تلاش کنید.", "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-1">
      {!installed && <button
        type="button"
        className="btn-quiet btn-sm"
        onClick={install}
        aria-label="نصب آفاق‌اپ"
        title="نصب آفاق‌اپ"
      >
        <Icon name="download" size={14} />
        <span className={showLabels ? "" : "hidden md:inline"}>نصب برنامه</span>
      </button>}
      {permission !== "unsupported" && (
        <button
          type="button"
          className="btn-quiet btn-sm"
          onClick={enabled ? disableNotifications : enableNotifications}
          disabled={busy}
          aria-label={enabled ? "خاموش کردن اعلان‌ها" : "فعال کردن اعلان‌ها"}
          title={enabled ? "اعلان‌ها فعال‌اند" : "فعال‌سازی اعلان‌های مرورگر"}
        >
          <Icon name={enabled ? "bell" : "bell-off"} size={14} />
          <span className={showLabels ? "" : "hidden md:inline"}>
            {busy ? "در حال انجام..." : enabled ? "اعلان‌ها فعال" : "فعال‌سازی اعلان"}
          </span>
        </button>
      )}
      {message && (
        <span role="status" className="sr-only" aria-live="polite">
          {message}
        </span>
      )}
    </div>
  );
}
