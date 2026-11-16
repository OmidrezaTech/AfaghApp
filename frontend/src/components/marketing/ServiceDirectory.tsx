"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import { Empty } from "@/components/ui";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";
import type { ServiceRow } from "@/lib/publicApi";
import { money } from "@/lib/types";

export default function ServiceDirectory({
  services,
}: {
  services: ServiceRow[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<number | null>(null);
  const search = normalizeSearch(query);
  const filtered = services.filter(
    (service) =>
      (category === null || service.id === category) &&
      normalizeSearch(
        [
          service.name,
          service.description,
          ...service.items.map((item) => item.name),
        ].join(" "),
      ).includes(search),
  );

  return (
    <div className="service-directory">
      <header className="directory-header">
        <span className="eyebrow">یک راه ساده برای کارهای شما</span>
        <h1>چه کاری را به آفاق می‌سپارید؟</h1>
        <p>
          خدمت را پیدا کنید، نرخ پایه را ببینید و با آگاهی درخواست بدهید. مبلغ
          نهایی پس از بررسی، در فاکتور مشخص می‌شود.
        </p>
        <label className="customer-list-search">
          <Icon name="search" size={21} />
          <span className="sr-only">جستجوی خدمات</span>
          <input
            type="search"
            placeholder="نام خدمت را بنویسید؛ مثلاً مالیات یا خودرو"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </header>
      {services.length > 0 && (
        <div
          className="directory-filters"
          role="group"
          aria-label="دسته‌بندی خدمات"
        >
          <button
            type="button"
            aria-pressed={category === null}
            onClick={() => setCategory(null)}
          >
            همهٔ خدمات
            <span>
              {services
                .reduce((count, service) => count + service.items.length, 0)
                .toLocaleString("fa-IR")}
            </span>
          </button>
          {services.map((service) => (
            <button
              type="button"
              key={service.id}
              aria-pressed={category === service.id}
              onClick={() => setCategory(service.id)}
            >
              <Icon name={serviceIcon(service.name)} size={15} />
              {service.name}
            </button>
          ))}
        </div>
      )}
      <p className="directory-results-count" role="status">
        {filtered.length.toLocaleString("fa-IR")} دستهٔ خدمت
        {query ? ` برای «${query}»` : " در دسترس شما"}
      </p>
      {filtered.length ? (
        <div className="directory-grid">
          {filtered.map((service, index) => (
            <section
              className={`directory-card discovery-tone-${index % 4}`}
              key={service.id}
            >
              <header>
                <span className="service-icon">
                  <Icon name={serviceIcon(service.name)} size={24} />
                </span>
                <div>
                  <h2>
                    <Link href={`/services/${service.slug}`}>
                      {service.name}
                    </Link>
                  </h2>
                  <p>
                    {service.items.length.toLocaleString("fa-IR")} خدمت در این
                    دسته
                  </p>
                </div>
              </header>
              {service.description && (
                <p className="directory-description">{service.description}</p>
              )}
              <ul>
                {service.items.map((item) => (
                  <li key={item.id}>
                    <span>{item.name}</span>
                    <strong>{money(item.price)}</strong>
                  </li>
                ))}
              </ul>
              <Link
                href={`/services/${service.slug}`}
                className="directory-card-link"
              >
                جزئیات و ثبت درخواست
                <Icon name="arrow" size={17} />
              </Link>
            </section>
          ))}
        </div>
      ) : (
        <Empty
          icon="search"
          title={
            services.length
              ? "خدمتی با این عبارت پیدا نشد"
              : "فعلاً خدمتی در دسترس نیست"
          }
          text={
            services.length
              ? "دسته‌بندی یا عبارت جستجو را تغییر دهید."
              : "برای راهنمایی با ما در ارتباط باشید یا کمی بعد دوباره سر بزنید."
          }
          action={
            services.length ? (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setQuery("");
                  setCategory(null);
                }}
              >
                نمایش همهٔ خدمات
              </button>
            ) : (
              <Link href="/contact" className="btn-ghost">
                ارتباط با ما
              </Link>
            )
          }
        />
      )}
      <div className="service-help">
        <span>
          <Icon name="headset" size={20} />
          برای انتخاب خدمت راهنمایی می‌خواهید؟
        </span>
        <Link href="/contact">
          با ما در ارتباط باشید
          <Icon name="arrow" size={17} />
        </Link>
      </div>
    </div>
  );
}
