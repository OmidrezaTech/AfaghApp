"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import OrderCard from "@/components/OrderCard";
import { Alert, Empty, Spinner, Stars } from "@/components/ui";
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
    api.get<Order[]>("/api/orders/available").then(setAvailable).catch(() => setAvailable([]));
    api.get<WalletInfo>("/api/wallet").then(setWallet).catch(() => setWallet(null));
  }, []);

  useEffect(() => {
    load();
    // real-time: درخواست جدید/تغییر وضعیت → رفرش بدون لود مجدد صفحه
    const onRefresh = () => load();
    window.addEventListener("afagh:order:new", onRefresh);
    window.addEventListener("afagh:order:status", onRefresh);
    window.addEventListener("afagh:order:accepted", onRefresh);
    window.addEventListener("afagh:wallet:changed", onRefresh);
    // وقتی سوکت دوباره وصل شد و خودمان آنلاین شدیم → لیست دوباره لود شود (رفع race قطعی سوکت)
    const onPresence = (e: Event) => {
      const d = (e as CustomEvent<{ userId?: number; isOnline?: boolean }>).detail;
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
  }, [load]);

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
        router.push(`/app/orders/${id}`);
      } else {
        load();
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (user === null) return <Spinner />;

  const stats = [
    { label: "موجودی کیف پول", value: wallet ? money(wallet.balance) : "—", icon: "wallet" },
    { label: "امتیاز", value: user.avgRating ? user.avgRating.toFixed(1) : "—", icon: "star" },
    { label: "نظرات", value: String(user.ratingCount), icon: "chat" },
    { label: "وضعیت", value: user.isOnline ? "آنلاین" : "آفلاین", icon: "user" },
  ] as { label: string; value: string; icon: IconName }[];

  return (
    <div className="space-y-6">
      <div className="card flex items-center gap-4 p-5">
        <div className="flex-1">
          <h1 className="text-lg font-black">{user.fullName}</h1>
          <p className="text-sm text-muted">
            {user.isOnline ? "در حال دریافت درخواست‌ها..." : "برای دریافت درخواست، آنلاین شوید"}
          </p>
        </div>
        <button className={user.isOnline ? "btn-danger" : "btn-primary"} onClick={toggleOnline}>
          <Icon name={user.isOnline ? "offline" : "online"} size={17} />
          {user.isOnline ? "خاموش کردن" : "آنلاین شو"}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4 text-center">
            <div className="flex justify-center text-accent">
              <Icon name={s.icon} size={22} />
            </div>
            <div className="mt-1 text-sm font-black">{s.value}</div>
            <div className="text-[11px] text-muted">{s.label}</div>
          </div>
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
            <Empty text={user.isOnline ? "فعلاً درخواستی نیست" : "برای دیدن درخواست‌ها آنلاین شوید"} />
          ) : (
            available.map((o) => (
              <div key={o.id} className="card p-4">
                <div className="mb-3">
                  <div className="mb-1 text-sm font-bold">
                    {o.title || o.categoryName} <span className="text-xs text-muted">· #{o.id}</span>
                  </div>
                  <p className="line-clamp-2 text-xs leading-5 text-muted">{o.description}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn-primary flex-1" onClick={() => accept(o.id, true)}>
                    <Icon name="check" size={16} />
                    قبول
                  </button>
                  <button className="btn-ghost flex-1" onClick={() => accept(o.id, false)}>
                    <Icon name="x" size={16} />
                    رد
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
