"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import {
  Alert,
  Empty,
  Spinner,
  Stars,
  StatCard,
  PageHeader,
} from "@/components/ui";
import RequestCard from "@/components/RequestCard";
import Icon from "@/components/Icon";
import { isOnline, usePresence } from "@/lib/presence";
import { money, type Order } from "@/lib/types";

interface Member {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  isOnline: boolean;
  avgRating: number;
  ratingCount: number;
}

/** نقطه آنلاین/آفلاین زنده */
function OnlineDot({ id, fallback }: { id: number; fallback?: boolean }) {
  const online = usePresence((s) => s.online);
  const isOn = isOnline(online, id) || !!fallback;
  return (
    <span
      title={isOn ? "آنلاین" : "آفلاین"}
      className={`inline-flex items-center gap-1.5 text-xs ${isOn ? "text-success" : "text-muted"}`}
    >
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full ring-2 ring-panel ${
          isOn ? "bg-success" : "bg-muted/40"
        }`}
      />
      {isOn ? "آنلاین" : "آفلاین"}
    </span>
  );
}

export default function InstituteHome() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [available, setAvailable] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  const loadTeam = useCallback(() => {
    api
      .get<Member[]>("/api/users/team")
      .then(setTeam)
      .catch((e) => {
        setError(e.message);
        setTeam([]);
      });
  }, []);
  const loadOrders = useCallback(() => {
    api
      .get<any[]>("/api/orders/institute")
      .then(setOrders)
      .catch((e) => {
        setError(e.message);
        setOrders([]);
      });
  }, []);
  const loadAvailable = useCallback(() => {
    api
      .get<Order[]>("/api/orders/available")
      .then(setAvailable)
      .catch((e) => {
        setError(e.message);
        setAvailable([]);
      });
  }, []);

  useEffect(() => {
    loadTeam();
    loadOrders();
    loadAvailable();
    // بلادرنگ: سفارش‌های جدید + تغییر وضعیت + حضور اعضا
    const handlers: Record<string, () => void> = {
      "afagh:order:new": () => {
        loadOrders();
        loadAvailable();
      },
      "afagh:order:status": () => {
        loadOrders();
        loadAvailable();
      },
      "afagh:order:accepted": () => {
        loadOrders();
        loadAvailable();
      },
      "afagh:order:released": loadOrders,
      "afagh:order:cancelled": () => {
        loadOrders();
        loadAvailable();
      },
    };
    for (const [ev, fn] of Object.entries(handlers))
      window.addEventListener(ev, fn);
    // حضور: بروزرسانی فقط دات‌ها (فقط fallbackهای isOnline را تازه می‌کند)
    const onPresence = () => loadTeam();
    window.addEventListener("afagh:presence", onPresence);
    const poll = setInterval(loadTeam, 60000); // نگهداری فهرست اعضا
    return () => {
      for (const [ev, fn] of Object.entries(handlers))
        window.removeEventListener(ev, fn);
      window.removeEventListener("afagh:presence", onPresence);
      clearInterval(poll);
    };
  }, [loadTeam, loadOrders, loadAvailable]);

  // آنلاین/آفلاین شدن مدیر (مثل اپراتور) - فقط آنلاین بودن، صف درخواست‌ها را می‌آورد
  const toggleOnline = async () => {
    setError("");
    try {
      const r = await api.post<{ isOnline: boolean }>("/api/users/me/online", {
        online: !user?.isOnline,
      });
      if (user) setUser({ ...user, isOnline: r.isOnline });
      loadAvailable();
    } catch (e: any) {
      setError(e.message);
    }
  };

  // قبول/رد درخواست - با قبول، مدیر خودش اپراتور سفارش می‌شود و به چت می‌رود
  const accept = async (id: number, accept: boolean) => {
    setError("");
    try {
      await api.post(`/api/orders/${id}/accept`, { accept });
      if (accept) {
        router.push(`/app/orders/${id}`);
      } else {
        loadAvailable();
        loadOrders();
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (!team || !orders) return <Spinner />;

  const completed = orders.filter((o) => o.status === "completed");
  const visibleRecentOrders = orders.filter(
    (o) => !["delivered", "completed", "disputed"].includes(o.status),
  );
  const totalIncome = completed.reduce(
    (s, o) => s + (o.operatorAmount ?? 0),
    0,
  );
  const avgRating =
    team.length > 0
      ? team.reduce((s, m) => s + (m.avgRating || 0), 0) /
          team.filter((m) => m.avgRating > 0).length || 0
      : 0;

  const sorted = [...team].sort((a, b) => b.avgRating - a.avgRating);

  return (
    <div className="institute-dashboard space-y-6">
      <PageHeader
        title="پنل مؤسسه"
        description="درخواست‌ها، عملکرد تیم و درآمد مؤسسه در یک نگاه."
      />

      {/* وضعیت آنلاین مدیر + دریافت کار */}
      <div className="flex flex-wrap items-center gap-4 border-b border-line pb-5">
        <div className="flex-1">
          <h2 className="text-base font-semibold">
            {user?.fullName ?? "مدیر موسسه"}
          </h2>
          <p className="text-sm text-muted">
            {user?.isOnline
              ? "در حال دریافت درخواست‌ها..."
              : "برای دریافت درخواست، آنلاین شوید"}
          </p>
        </div>
        <button
          className={user?.isOnline ? "btn-ghost" : "btn-primary"}
          onClick={toggleOnline}
        >
          <Icon name={user?.isOnline ? "offline" : "online"} size={17} />
          {user?.isOnline ? "خاموش کردن" : "آنلاین شو"}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="درآمد کل مؤسسه"
          value={money(totalIncome)}
          icon="wallet"
        />
        <StatCard
          label="اعضای تیم"
          value={team.length.toLocaleString("fa-IR")}
          icon="users"
        />
        <StatCard
          label="کارهای تکمیل‌شده"
          value={completed.length.toLocaleString("fa-IR")}
          icon="check"
        />
        <StatCard
          label="میانگین امتیاز تیم"
          value={
            avgRating
              ? avgRating.toLocaleString("fa-IR", { maximumFractionDigits: 1 })
              : "—"
          }
          icon="star"
        />
      </div>

      {/* درخواست‌های جدید - مدیر می‌تواند خودش کار بگیرد */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="bell" size={16} />
          درخواست‌های جدید ({available?.length ?? 0})
        </h2>
        <div className="space-y-3">
          {available === null ? (
            <Spinner />
          ) : available.length === 0 ? (
            <Empty
              text={
                user?.isOnline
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

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="users" size={16} />
          جدول مقایسه اپراتورها
        </h2>
        {team.length === 0 ? (
          <Empty text="هنوز عضوی ندارید. از تب «تیم من» دعوت کنید." />
        ) : (
          <div className="table-surface overflow-x-auto">
            <table className="data-table ">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="p-3 text-right">نام</th>
                  <th className="p-3 text-right">نقش</th>
                  <th className="p-3 text-right">امتیاز</th>
                  <th className="p-3 text-right">وضعیت</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-line/50 last:border-0"
                  >
                    <td className="p-3 font-bold">{m.fullName}</td>
                    <td className="p-3 text-muted">
                      {m.role === "institute_manager" ? "مدیر" : "کارمند"}
                    </td>
                    <td className="p-3">
                      <Stars value={m.avgRating} size="text-xs" />
                    </td>
                    <td className="p-3">
                      <OnlineDot id={m.id} fallback={m.isOnline} />
                    </td>
                    <td className="p-3">
                      <Link
                        href={`/institute/team?member=${m.id}`}
                        className="text-xs text-accent"
                      >
                        جزئیات
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted">
          <Icon name="box" size={16} />
          آخرین سفارش‌های موسسه
        </h2>
        {visibleRecentOrders.length === 0 ? (
          <Empty text="سفارش قابل نمایش وجود ندارد" />
        ) : (
          <div className="card !p-0 divide-y divide-line">
            {visibleRecentOrders.slice(0, 10).map((o) => (
              <Link
                key={o.id}
                href={`/app/orders/${o.id}`}
                className="flex items-center justify-between p-4 text-sm hover:bg-ink/[0.04]"
              >
                <span className="font-bold">{o.title || o.categoryName}</span>
                <span className="text-xs text-muted">
                  {money(o.operatorAmount)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
