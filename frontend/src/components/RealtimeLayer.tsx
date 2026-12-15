"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/lib/store";
import { usePresence } from "@/lib/presence";
import { notify } from "@/lib/toast";

/**
 * لایه real-time سراسری - یک‌بار در Shell mount می‌شود:
 * - هر رخداد مرتبط → نوتیفیکیشن توست + صدا
 * - صفحات از طریق window event های "afagh:<event>" بدون لود مجدد به‌روز می‌شوند
 * - قبول سفارش توسط اپراتور → اپراتور خودکار به چت سفارش می‌رود
 */

const FA_STATUS: Record<string, string> = {
  accepted: "اپراتور قبول کرد",
  invoiced: "فاکتور صادر شد",
  paid: "پرداخت تایید شد",
  delivered: "کار تحویل داده شد",
  completed: "کار تکمیل شد",
  disputed: "در جریان داوری",
  cancelled: "سفارش لغو شد",
};

function emitLocal(type: string, detail: unknown) {
  window.dispatchEvent(new CustomEvent(`afagh:${type}`, { detail }));
}

function orderUrl(role: string | undefined, orderId: number): string {
  return role === "operator"
    ? `/operator/jobs?order=${orderId}`
    : `/app?order=${orderId}`;
}

function isViewingOrder(role: string | undefined, orderId: number): boolean {
  if (role === "operator") {
    return window.location.pathname === "/operator/jobs" &&
      new URLSearchParams(window.location.search).get("order") === String(orderId);
  }
  return window.location.pathname.startsWith(`/app/orders/${orderId}`) ||
    (window.location.pathname === "/app" && new URLSearchParams(window.location.search).get("order") === String(orderId));
}

function notifyBrowser(title: string, body: string, url: string) {
  if (
    document.visibilityState === "visible" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  )
    return;
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready
      .then((registration) =>
        registration.showNotification(title, {
          body,
          icon: "/afagh-logo.png",
          badge: "/afagh-notification-badge.png",
          dir: "rtl",
          lang: "fa",
          data: { url },
        }),
      )
      .catch(() => {});
  } else {
    new Notification(title, { body, icon: "/afagh-logo.png" });
  }
}

let beepCtx: AudioContext | null = null;
function beep() {
  try {
    beepCtx ??= new AudioContext();
    const osc = beepCtx.createOscillator();
    const gain = beepCtx.createGain();
    osc.connect(gain);
    gain.connect(beepCtx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, beepCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, beepCtx.currentTime + 0.35);
    osc.start();
    osc.stop(beepCtx.currentTime + 0.35);
  } catch {
    /* صدا اختیاری است */
  }
}

export default function RealtimeLayer() {
  const router = useRouter();
  const user = useAuth((s) => s.user);

  const role = user?.role;
  const userId = user?.id;

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // ---------- پایداری اتصال ----------
    // اگر ارتباط قطع شد، همه‌چیز دوباره زنده می‌شود (بعد از برقراری مجدد).
    const onReconnect = () => {
      // رویدادهای جاافتاده در زمان قطعی با یک fetch سبک جبران می‌شوند
      emitLocal("socket:reconnected", {});
    };
    socket.on("connect", onReconnect);
    socket.on("disconnect", (reason: string) => {
      // قطع موقت: کلاینت خودش دوباره وصل می‌شود؛ فقط به کاربر اطلاع می‌دهیم
      // تا با رفرس دستی نتواند چیزی را از دست بدهد.
      if (reason !== "io client disconnect") {
        emitLocal("socket:offline", {});
      }
    });

    // ---------- سفارش‌ها ----------

    // درخواست جدید برای اپراتورها
    const onOrderNew = (d: { orderId: number; customerId: number; category: string }) => {
      emitLocal("order:new", d);
      if (role === "operator" || role === "institute_manager") {
        beep();
        notify("🆕 درخواست کار جدید", `${d.category} — سفارش #${d.orderId}`, "info", "/operator");
        notifyBrowser("درخواست کار جدید", `${d.category} — سفارش #${d.orderId}`, "/operator");
      }
    };

    // تغییر وضعیت سفارش (قبول/فاکتور/پرداخت/تحویل/تکمیل)
    const onOrderStatus = (d: { orderId: number; status: string }) => {
      emitLocal("order:status", d);
      const st = FA_STATUS[d.status];
      if (!st) return;
      beep();
      const target = orderUrl(role, d.orderId);
      notify(`سفارش #${d.orderId}`, st, d.status === "completed" ? "success" : "info", target);
      notifyBrowser(`سفارش #${d.orderId}`, st, target);
    };

    // اپراتور سفارش را قبول کرد → سوییچ خودکار طرفین به پیام‌رسان
    const onOrderAccepted = (d: { orderId: number }) => {
      emitLocal("order:accepted", d);
      const target = orderUrl(role, d.orderId);
      if (!isViewingOrder(role, d.orderId)) {
        if (role === "operator" || role === "institute_manager") {
          notify("سفارش قبول شد", "به گفتگو با مشتری متصل شدید", "success");
          router.push(target);
        } else if (role === "customer") {
          notify("اپراتور قبول کرد", "به گفتگو متصل شدید", "success");
          router.push(target);
        }
      }
    };

    // ---------- کیف پول ----------

    const onChargeApproved = (d: { chargeId?: number; txId?: number; note?: string | null }) => {
      beep();
      notify("کیف پول شارژ شد", d.note || "مبلغ درخواستی به موجودی شما اضافه شد", "success", "/app/wallet");
      emitLocal("wallet:changed", d);
    };
    const onChargeRejected = (d: { chargeId?: number; note?: string | null }) => {
      beep();
      notify("درخواست شارژ رد شد", d.note || "برای بررسی بیشتر با پشتیبانی در تماس باشید", "danger", "/app/wallet");
      emitLocal("wallet:changed", d);
    };
    const onSettlementPaid = (d: { settlementId?: number }) => {
      beep();
      notify("تسویه انجام شد", "مبلغ به شبا شما واریز شد", "success", "/app/wallet");
      emitLocal("wallet:changed", d);
    };
    const onSettlementRejected = (d: { settlementId?: number }) => {
      beep();
      notify("درخواست تسویه رد شد", undefined, "danger", "/app/wallet");
      emitLocal("wallet:changed", d);
    };

    // ---------- چت‌ها ----------

    const onMessageNew = (d: { orderId: number; message: { id: number; senderId: number } }) => {
      emitLocal("message:new", d);
      if (d.message?.senderId !== userId && !isViewingOrder(role, d.orderId)) {
        beep();
        notify(`پیام جدید — سفارش #${d.orderId}`, undefined, "info", orderUrl(role, d.orderId));
      }
    };

    // نتیجه ریویو مدرک ضمیمه‌شده (بانک مدارک) توسط اپراتور
    const onMessageReview = (d: {
      orderId: number;
      message: { id: number; senderId: number; reviewStatus: string; title?: string | null };
    }) => {
      emitLocal("message:review", d);
      const m = d.message;
      if (!m || m.senderId === userId) return;  // خود اپراتور نیازی به نوتیفیکیشن ندارد
      const ok = m.reviewStatus === "approved";
      beep();
      notify(
        ok ? "مدرک تایید شد" : "مدرک رد شد",
        `${m.title ?? "مدرک"} — سفارش #${d.orderId}`,
        ok ? "success" : "warn",
        orderUrl(role, d.orderId),
      );
    };

    const onSupportNew = (d: { conversationId?: number; fromSupport?: boolean; userId?: number; userName?: string }) => {
      emitLocal("support:new-message", d);
      if (role === "admin" || role === "support") {
        beep();
        notify("پیام پشتیبانی", `${d.userName ?? "کاربر"} پیام داد`, "info", "/support");
      } else if (d.fromSupport) {
        beep();
        notify("پاسخ پشتیبانی", "پیام جدید دارید", "info", "/support-center");
      }
      emitLocal("support:list", d);
    };    // ---------- موسسه ----------
    // دعوت به موسسه → اپراتور آزاد تصمیم می‌گیرد (بله/خیر)
    const onInstituteInvited = (d: { instituteName?: string }) => {
      emitLocal("institute:invited", d);
      beep();
      notify(
        "دعوت به موسسه",
        `${d.instituteName ?? "یک موسسه"} شما را دعوت کرده — در پروفایل پاسخ دهید`,
        "info",
        "/profile"
      );
    };
    const onInviteAccepted = (d: { fullName?: string }) => {
      emitLocal("institute:invite-accepted", d);
      if (role === "institute_manager") {
        beep();
        notify("دعوت پذیرفته شد", `${d.fullName ?? "اپراتور"} به موسسه پیوست`, "success", "/institute/team");
      }
    };
    const onInviteRejected = (d: { fullName?: string }) => {
      emitLocal("institute:invite-rejected", d);
      if (role === "institute_manager") {
        notify("دعوت رد شد", `${d.fullName ?? "اپراتور"} دعوت را نپذیرفت`, "warn", "/institute/team");
      }
    };

    // ---------- تقویم حضور/مرخصی (اعلام مدیر موسسه به اپراتور) ----------
    const onAttendanceUpdated = (d: {
      day?: string;
      status?: string;
      leaveFrom?: string | null;
      leaveTo?: string | null;
      instituteName?: string | null;
      title?: string;
      tone?: string;
      message?: string;
    }) => {
      emitLocal("attendance:updated", d);
      beep();
      notify(
        d.title ?? "تقویم حضور به‌روز شد",
        `${d.instituteName ? `موسسه ${d.instituteName}: ` : ""}${d.message ?? ""}`.trim(),
        (d.tone as "info" | "warn" | "success") ?? "info",
        "/operator"
      );
    };
    socket.on("attendance:updated", onAttendanceUpdated);

    // ---------- دفاعیه در پرونده شکایت ----------
    const onComplaintDefense = (d: { complaintId?: number; orderId?: number; defenderName?: string }) => {
      emitLocal("complaint:defense", d);
      beep();
      notify(
        "دفاعیه ثبت شد",
        `${d.defenderName ?? "طرف مقابل"} در پرونده شکایت سفارش #${d.orderId ?? ""} دفاعیه نوشت`,
        "info",
        "/app/complaints"
      );
    };
    socket.on("complaint:defense", onComplaintDefense);

    // ---------- حضور آنلاین/آفلاین ----------
    const onPresence = (d: { userId: number; isOnline: boolean }) => {
      usePresence.getState().setPresence(d.userId, d.isOnline);
      // حضور خود کاربر (مثلا بعد از ریکانکت سوکت) → بروزرسانی store وضعیت آنلاین
      if (userId && d.userId === userId) {
        const u = useAuth.getState().user;
        if (u && u.isOnline !== d.isOnline) useAuth.getState().setUser({ ...u, isOnline: d.isOnline });
      }
      emitLocal("presence", d);
    };
    socket.on("user:presence", onPresence);

    // ---------- تیم پشتیبانی ----------
    // رخدادهای تیم پشتیبانی (ادمین/پشتیبان) - event name های مخصوص staff
    const staffEvents = ["wallet:charge-new", "settlement:new", "ticket:new", "complaint:new", "verdict:needs-execution"];
    const staffHandlers: Record<string, (d: Record<string, unknown>) => void> = {};
    if (role === "admin" || role === "support") {
      const meta: Record<string, { title: string; body?: string; href: string }> = {
        "wallet:charge-new": { title: "درخواست شارژ کیف پول", body: "بررسی و تایید کنید", href: "/admin/payments" },
        "settlement:new": { title: "درخواست تسویه جدید", body: "بررسی و واریز کنید", href: "/admin/payments" },
        "ticket:new": { title: "گفتگوی پشتیبانی جدید", href: "/support" },
        "complaint:new": { title: "شکایت جدید", body: "نیاز به داوری", href: "/support/complaints" },
        "verdict:needs-execution": { title: "رأی داوری منتظر اجرا", href: "/support/complaints" },
      };
      for (const ev of staffEvents) {
        staffHandlers[ev] = (d) => {
          emitLocal("staff:refresh", { event: ev, data: d });
          beep();
          const m = meta[ev];
          notify(m.title, m.body, "info", m.href);
        };
        socket.on(ev, staffHandlers[ev]);
      }
    }

    socket.on("order:new", onOrderNew);
    socket.on("order:status", onOrderStatus);
    socket.on("institute:invited", onInstituteInvited);
    socket.on("institute:invite-accepted", onInviteAccepted);
    socket.on("institute:invite-rejected", onInviteRejected);
    socket.on("order:accepted", onOrderAccepted);
    socket.on("order:paid", onOrderStatus);
    socket.on("message:new", onMessageNew);
    socket.on("message:review", onMessageReview);
    socket.on("support:new-message", onSupportNew);
    socket.on("wallet:charge-approved", onChargeApproved);
    socket.on("wallet:charge-rejected", onChargeRejected);
    socket.on("settlement:paid", onSettlementPaid);
    socket.on("settlement:rejected", onSettlementRejected);
    socket.on("complaint:defense", onComplaintDefense);

    return () => {
      socket.off("connect", onReconnect);
      socket.off("order:new", onOrderNew);
      socket.off("order:status", onOrderStatus);
      socket.off("institute:invited", onInstituteInvited);
      socket.off("institute:invite-accepted", onInviteAccepted);
      socket.off("institute:invite-rejected", onInviteRejected);
      socket.off("order:accepted", onOrderAccepted);
      socket.off("order:paid", onOrderStatus);
      socket.off("message:new", onMessageNew);
      socket.off("message:review", onMessageReview);
      socket.off("support:new-message", onSupportNew);
      socket.off("wallet:charge-approved", onChargeApproved);
      socket.off("wallet:charge-rejected", onChargeRejected);
      socket.off("settlement:paid", onSettlementPaid);
      socket.off("settlement:rejected", onSettlementRejected);
      socket.off("attendance:updated", onAttendanceUpdated);
      socket.off("complaint:defense", onComplaintDefense);
      socket.off("user:presence", onPresence);
      for (const ev of staffEvents) {
        if (staffHandlers[ev]) socket.off(ev, staffHandlers[ev]);
      }
    };
  }, [role, userId, router]);

  return null;
}
