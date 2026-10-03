"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner } from "@/components/ui";
import Icon from "@/components/Icon";

interface ServiceType {
  id: number;
  name: string;
  description?: string;
  items: { id: number; name: string; basePrice: number }[];
}

/**
 * صفحه «کار جدید» - فقط کارت‌های حوزه خدمت؛ بدون سوال اضافه.
 * جزئیات کار بعداً در چت با اپراتور هماهنگ می‌شود.
 */
export default function NewOrderPage() {
  const router = useRouter();
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<ServiceType[]>("/api/orders/service-catalog").then(setTypes).catch(() => setTypes([]));
  }, []);

  const pick = async (t: ServiceType) => {
    setError("");
    setBusyId(t.id);
    try {
      const order = await api.post<{ id: number }>("/api/orders", {
        serviceTypeId: t.id,
        description: "",
      });
      router.replace(`/app/orders/${order.id}`);
    } catch (e: any) {
      setError(e.message);
      setBusyId(null);
    }
  };

  if (types === null) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h1 className="text-xl font-black">در چه حوزه‌ای کمک می‌خواهید؟</h1>
        <p className="mt-1 text-sm text-muted">یکی از حوزه‌ها را انتخاب کنید — بقیه را در چت هماهنگ می‌کنیم</p>
      </div>

      {error && <Alert>{error}</Alert>}

      {types.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          فعلاً حوزه‌ای ثبت نشده است — بعداً دوباره سر بزنید
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {types.map((t) => (
            <button
              key={t.id}
              disabled={busyId !== null}
              onClick={() => pick(t)}
              className="card group flex flex-col items-center gap-2 p-6 text-center transition-all hover:border-brand/60 hover:bg-accent/5 active:scale-95 disabled:opacity-50"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent transition-transform group-hover:scale-110">
                <Icon name="gear" size={26} />
              </span>
              <span className="text-sm font-black leading-6">{t.name}</span>
              {t.items.length > 0 && (
                <span className="text-[11px] text-muted">
                  {t.items.length} زیرخدمت · از{" "}
                  {Math.min(...t.items.map((i) => i.basePrice)).toLocaleString("fa-IR")} تومان
                </span>
              )}
              {busyId === t.id && <span className="text-[11px] text-accent">در حال ثبت...</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
