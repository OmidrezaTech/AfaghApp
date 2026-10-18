"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import OrderCard from "@/components/OrderCard";
import { Alert, Empty, Spinner, Stars, StatCard } from "@/components/ui";
import RequestCard from "@/components/RequestCard";
import Icon, { type IconName } from "@/components/Icon";
import { money, type Order } from "@/lib/types";

interface WalletInfo {
  balance: number;
  hasPendingSettlement: boolean;
}

export default function OperatorHome() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [available, setAvailable] = useState<Order[] | null>(null);
  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api
      .get<Order[]>("/api/orders/available")
      .then(setAvailable)
      .catch((e) => {
        setError(e.message);
        setAvailable([]);
      });
    api
      .get<WalletInfo>("/api/wallet")
      .then(setWallet)
      .catch((e) => {
        setError(e.message);
        setWallet(null);
      });
  }, []);

  useEffect(() => {
    if (user?.status !== "active") {
      setAvailable([]);
      setWallet(null);
      return;
    }
    load();
    // real-time: درخواست جدید/تغییر وضعیت → رفرش بدون لود مجدد صفحه
    const onRefresh = () => load();
    window.addEventListener("afagh:order:new", onRefresh);
    window.addEventListener("afagh:order:status", onRefresh);
    window.addEventListener("afagh:order:accepted", onRefresh);
    window.addEventListener("afagh:wallet:changed", onRefresh);
    // وقتی سوکت دوباره وصل شد و خودمان آنلاین شدیم → لیست دوباره لود شود (رفع race قطعی سوکت)
    const onPresence = (e: Event) => {
      const d = (e as CustomEvent<{ userId?: number; isOnline?: boolean }>)
        .detail;
      if (d?.isOnline) load();
    };
    window.addEventListener("afagh:presence", onPresence);
    return () => {
      window.removeEventListener("afagh:order:new", onRefresh);
      window.removeEventListener("afagh:order:status", onRefresh);
      window.removeEventListener("afagh:order:accepted", onRefresh);
      window.removeEventListener("afagh:wallet:changed", onRefresh);
      window.removeEventListener("afagh:presence", onPresence);
    };
  }, [load, user?.status]);

  const toggleOnline = async () => {
    setError("");
    try {
      const r = await api.post<{ isOnline: boolean }>("/api/users/me/online", {
        online: !user?.isOnline,
      });
      if (user) setUser({ ...user, isOnline: r.isOnline });
    } catch (e: any) {
      setError(e.message);
    }
  };

  const accept = async (id: number, accept: boolean) => {
    setError("");
    try {
      await api.post(`/api/orders/${id}/accept`, { accept });
      if (accept) {
        // سوییچ مستقیم به پیام‌رسان سفارش
        router.push(`/operator/jobs?order=${id}`);
      } else {
        load();
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (user === null) return <Spinner />;

  if (user.status === "pending") {
    const registrationStages = [
      { title: "ثبت درخواست", detail: "انجام شد", done: true },
      { title: "بررسی مدارک", detail: "در حال بررسی", done: false },
      { title: "فعال‌سازی پنل", detail: "پس از تأیید مالک", done: false },
    ];
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h1 className="page-title">پیگیری ثبت‌نام اپراتور</h1>
          <p className="mt-1 text-sm text-muted">
            درخواست شما ثبت شده و نتیجهٔ بررسی همین‌جا نمایش داده می‌شود.
          </p>
        </div>
        <section className="card space-y-5 p-5">
          <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4">
            <Icon name="clock" size={20} className="mt-0.5 shrink-0 text-warn" />
            <div>
              <h2 className="text-sm font-bold">وضعیت: در انتظار تأیید مالک</h2>
              <p className="mt-1 text-xs leading-6 text-muted">
                مدارک ثبت‌نام برای مالک ارسال شده است. تا زمان تأیید، دریافت و قبول کار غیرفعال است. می‌توانید اطلاعات پروفایل را تکمیل کنید یا با پشتیبانی گفتگو کنید.
              </p>
            </div>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {registrationStages.map(({ title, detail, done }) => (
              <li
                key={title}
                className={`rounded-xl border p-3 ${done ? "border-success/30 bg-success/5" : "border-line bg-panel2/50"}`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Icon
                    name={done ? "check" : "clock"}
                    size={14}
                    className={done ? "text-success" : "text-warn"}
                  />
                  {title}
                </div>
                <p className="mt-1 text-[11px] text-muted">{detail}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button className="btn-primary" onClick={() => router.push("/profile")}>
              <Icon name="user" size={15} />
              تکمیل پروفایل
            </button>
            <button className="btn-ghost" onClick={() => router.push("/support-center")}>
              <Icon name="headset" size={15} />
              گفتگو با پشتیبانی
            </button>
          </div>
        </section>
      </div>
    );
  }

  const stats = [
    {
      label: "موجودی کیف پول",
      value: wallet ? money(wallet.balance) : "—",
      icon: "wallet",
    },
    {
      label: "امتیاز",
      value: user.avgRating ? user.avgRating.toFixed(1) : "—",
      icon: "star",
    },
    { label: "نظرات", value: String(user.ratingCount), icon: "chat" },
    {
      label: "وضعیت",
      value: user.isOnline ? "آنلاین" : "آفلاین",
      icon: "user",
    },
  ] as { label: string; value: string; icon: IconName }[];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="page-header items-center">
        <div className="flex-1">
          <h1 className="page-title ">{user.fullName}</h1>
          <p className="text-sm text-muted">
            {user.isOnline
              ? "در حال دریافت درخواست‌ها..."
              : "برای دریافت درخواست، آنلاین شوید"}
          </p>
        </div>
        <button
          className={user.isOnline ? "btn-ghost" : "btn-primary"}
          onClick={toggleOnline}
        >
          <Icon name={user.isOnline ? "offline" : "online"} size={17} />
          {user.isOnline ? "خاموش کردن" : "آنلاین شو"}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <StatCard
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
          />
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-bold text-muted">
          درخواست‌های جدید ({available?.length ?? 0})
        </h2>
        <div className="space-y-3">
          {available === null ? (
            <Spinner />
          ) : available.length === 0 ? (
            <Empty
              text={
                user.isOnline
                  ? "فعلاً درخواستی نیست"
                  : "برای دیدن درخواست‌ها آنلاین شوید"
              }
            />
          ) : (
            available.map((o) => (
              <RequestCard key={o.id} order={o} onDecision={accept} />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
