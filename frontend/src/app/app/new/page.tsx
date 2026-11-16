"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Alert, Spinner, Empty, PageHeader, ErrorState } from "@/components/ui";
import Icon from "@/components/Icon";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";
import { money } from "@/lib/types";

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
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(() => {
    setLoadError("");
    setTypes(null);
    api
      .get<ServiceType[]>("/api/orders/service-catalog")
      .then(setTypes)
      .catch((event) => {
        setLoadError(event.message);
        setTypes([]);
      });
  }, []);
  useEffect(load, [load]);

  const selected = types?.find((type) => type.id === selectedId);
  const submit = async () => {
    if (!selected || busy) return;
    setError("");
    setBusy(true);
    try {
      const order = await api.post<{ id: number }>("/api/orders", {
        serviceTypeId: selected.id,
        description: "",
      });
      router.replace(`/app?order=${order.id}`);
    } catch (event: unknown) {
      setError(
        event instanceof Error
          ? event.message
          : "درخواست ثبت نشد. دوباره تلاش کنید.",
      );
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
      <Link href="/app" className="request-breadcrumb">
        <Icon name="back" size={14} />
        درخواست‌های من
      </Link>
      <ol className="request-progress" aria-label="مسیر درخواست">
        <li aria-current="step">
          <span>۱</span>انتخاب خدمت
        </li>
        <li>
          <span>۲</span>گفتگو و فاکتور
        </li>
        <li>
          <span>۳</span>دریافت نتیجه
        </li>
      </ol>
      <PageHeader
        title="چه کاری را به آفاق می‌سپارید؟"
        description="دستهٔ خدمت را انتخاب کنید؛ جزئیات و مدارک را بعد از ثبت درخواست، در گفتگو با اپراتور هماهنگ می‌کنید."
      />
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
                      <span className="request-category-top">
                        <span className="service-icon">
                          <Icon name={serviceIcon(type.name)} size={25} />
                        </span>
                        <input
                          type="radio"
                          name="service-category"
                          value={type.id}
                          checked={selectedId === type.id}
                          onChange={() => {
                            setSelectedId(type.id);
                            setError("");
                          }}
                          aria-label={type.name}
                        />
                      </span>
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
                      <small>
                        {type.items.length
                          ? `نرخ پایه از ${money(Math.min(...type.items.map((item) => item.basePrice)))}`
                          : "هزینه پس از بررسی درخواست مشخص می‌شود"}
                      </small>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </div>
          <aside
            className="request-summary"
            data-selected={!!selected}
            aria-label="خلاصهٔ درخواست"
          >
            <h2>یک قدم تا شروع</h2>
            <div className="request-summary-selection" aria-live="polite">
              {selected ? (
                <>
                  <span className="service-icon">
                    <Icon name={serviceIcon(selected.name)} size={23} />
                  </span>
                  <div>
                    <strong>{selected.name}</strong>
                    <small>گفتگوی اختصاصی با اپراتور</small>
                  </div>
                </>
              ) : (
                <p>برای شروع، یکی از دسته‌های خدمات را انتخاب کنید.</p>
              )}
            </div>
            <p>
              بعد از ثبت، درخواست شما در صف پذیرش اپراتور قرار می‌گیرد. جزئیات،
              مدارک و فاکتور در صفحهٔ همان درخواست در دسترس است.
            </p>
            <button
              type="submit"
              disabled={!selected || busy}
              className="btn-primary"
            >
              {busy ? "در حال ثبت درخواست..." : "ثبت درخواست و شروع گفتگو"}
              <Icon name={busy ? "clock" : "arrow"} size={16} />
            </button>
            {error && <Alert>{error}</Alert>}
            <span className="request-summary-note">
              <Icon name="lock" size={13} />
              با ثبت درخواست پرداختی انجام نمی‌شود؛ ابتدا فاکتور را بررسی
              می‌کنید.
            </span>
          </aside>
        </form>
      )}
    </div>
  );
}
