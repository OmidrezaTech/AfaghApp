"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, Empty, PageHeader } from "@/components/ui";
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
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then(setTypes)
      .catch((e) => {
        setError(e.message);
        setTypes([]);
      });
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
    <div className="space-y-6">
      <PageHeader
        title="چه کاری می‌خواهید انجام دهید؟"
        description="دسته خدمت را انتخاب کنید. در صفحه بعد، جزئیات و مدارک درخواست را ثبت می‌کنید و ادامه کار را با اپراتور هماهنگ می‌کنید."
      />
      {error && <Alert>{error}</Alert>}

      {types.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          فعلاً خدمتی برای انتخاب وجود ندارد. کمی بعد دوباره سر بزنید.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {types.map((t) => (
            <button
              key={t.id}
              disabled={busyId !== null}
              onClick={() => pick(t)}
              className="card-link group flex min-h-44 flex-col items-start gap-3 p-5 text-right disabled:opacity-50"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/5 text-accent ">
                <Icon name="briefcase" size={19} />
              </span>
              <span className="text-sm font-semibold leading-6">{t.name}</span>
              {t.items.length > 0 && (
                <span className="text-[11px] text-muted">
                  {t.items.length.toLocaleString("fa-IR")} خدمت · از{" "}
                  {Math.min(...t.items.map((i) => i.basePrice)).toLocaleString(
                    "fa-IR",
                  )}{" "}
                  تومان
                </span>
              )}
              <span className="mt-auto inline-flex items-center gap-1.5 text-xs font-bold text-accent">
                انتخاب این دسته <Icon name="forward" size={14} />
              </span>
              {busyId === t.id && (
                <span className="text-[11px] text-accent">در حال ثبت...</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
