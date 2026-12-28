"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, Empty, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";

interface ServiceType {
  id: number;
  name: string;
  description?: string;
  items: { id: number; name: string; basePrice: number }[];
}

/** Category selection is reversible. Only the explicit submit creates an order. */
export default function NewOrderPage() {
  const router = useRouter();
  const [types, setTypes] = useState<ServiceType[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedItemName, setSelectedItemName] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(() => {
    setLoadError("");
    setTypes(null);
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then((catalog) => {
        setTypes(catalog);
        const service = new URLSearchParams(window.location.search).get("service");
        if (!service || !/^\d{1,10}$/.test(service)) return;
        for (const type of catalog) {
          const item = type.items.find((candidate) => String(candidate.id) === service);
          if (item) {
            setSelectedId(type.id);
            setSelectedItemName(item.name);
            break;
          }
        }
      })
      .catch((event) => {
        setLoadError(event.message);
        setTypes([]);
      });
  }, []);
  useEffect(load, [load]);

  const selected = types?.find((type) => type.id === selectedId);
  const submit = async () => {
    if (!selected || submitting.current) return;
    submitting.current = true;
    setError("");
    setBusy(true);
    try {
      const order = await api.post<{ id: number }>("/api/orders", {
        serviceTypeId: selected.id,
        description: selectedItemName,
      });
      router.replace(`/app?order=${order.id}`);
    } catch (event: unknown) {
      setError(
        event instanceof Error
          ? event.message
          : "درخواست ثبت نشد. دوباره تلاش کنید.",
      );
      submitting.current = false;
      setBusy(false);
    }
  };

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (types === null) return <Spinner label="در حال دریافت خدمات..." />;
  const filtered = types.filter((type) =>
    normalizeSearch(
      `${type.name} ${type.description || ""} ${type.items.map((item) => item.name).join(" ")}`,
    ).includes(normalizeSearch(query)),
  );

  return (
    <div className="new-request">
      <p className="request-intro">
        خدمت موردنیازتان را انتخاب کنید؛ جزئیات را در گفتگو با اپراتور هماهنگ
        می‌کنید.
      </p>
      {types.length === 0 ? (
        <Empty
          title="فعلاً خدمتی در دسترس نیست"
          text="کمی بعد دوباره سر بزنید یا موضوع را با پشتیبانی در میان بگذارید."
          action={
            <Link href="/support-center" className="btn-ghost">
              ارتباط با پشتیبانی
            </Link>
          }
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="request-selection-layout"
        >
          <div>
            <label className="customer-list-search !mt-0">
              <Icon name="search" size={18} />
              <span className="sr-only">جستجوی دستهٔ خدمت</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="جستجو در خدمات؛ مثلاً مالیات یا خودرو"
              />
            </label>
            <span className="request-search-count" role="status">
              {filtered.length.toLocaleString("fa-IR")} دستهٔ خدمت در دسترس
            </span>
            <fieldset disabled={busy}>
              <legend className="sr-only">انتخاب دستهٔ خدمت</legend>
              {filtered.length === 0 ? (
                <Empty
                  icon="search"
                  title="خدمتی پیدا نشد"
                  text="نام کوتاه‌تر یا عنوان کلی خدمت را امتحان کنید."
                  action={
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="btn-ghost btn-sm"
                    >
                      نمایش همهٔ خدمات
                    </button>
                  }
                />
              ) : (
                <div className="request-category-grid">
                  {filtered.map((type) => (
                    <label key={type.id} className="request-category">
                      <span className="service-icon">
                        <Icon name={serviceIcon(type.name)} size={23} />
                      </span>
                      <span className="request-category-copy">
                        <strong>{type.name}</strong>
                        <p>
                          {type.items.length
                            ? type.items
                                .slice(0, 3)
                                .map((item) => item.name)
                                .join("، ")
                            : type.description ||
                              "جزئیات را با اپراتور در میان بگذارید."}
                        </p>
                      </span>
                      <input
                        type="radio"
                        name="service-category"
                        value={type.id}
                        checked={selectedId === type.id}
                        onChange={() => {
                          setSelectedId(type.id);
                          if (type.id !== selectedId) setSelectedItemName("");
                          setError("");
                        }}
                        aria-label={type.name}
                      />
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </div>
          <div className="request-submit-actions">
            {selectedItemName && <p className="text-sm font-bold text-ink">خدمت انتخابی: {selectedItemName}</p>}
            {error && <Alert>{error}</Alert>}
            <button
              type="submit"
              disabled={!selected || busy}
              className="btn-primary"
            >
              {busy ? "در حال ثبت درخواست…" : "ثبت درخواست و شروع گفتگو"}
              <Icon name={busy ? "clock" : "arrow"} size={18} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
