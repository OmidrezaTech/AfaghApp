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
  initialQuery = "",
}: {
  services: ServiceRow[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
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
        <h1>خدمات و تعرفه‌ها</h1>
        <p>
          خدمت موردنظرتان را پیدا کنید، قیمت پایه را ببینید و برای توضیحات یا
          ثبت درخواست، همان خدمت را باز کنید.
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
          {filtered.map((service) => (
            <section key={service.id} className="directory-card">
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
              {service.items.length > 0 ? (
                <ul aria-label="قیمت پایهٔ خدمات این دسته">
                  {service.items.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/services/${service.slug}#service-${item.id}`}
                        className="directory-item-link"
                      >
                        <span>{item.name}</span>
                        <strong><span className="sr-only">قیمت پایه </span>{money(item.price)}</strong>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="directory-description">هنوز خدمتی در این دسته ثبت نشده است.</p>
              )}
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
      <section className="card mt-6 space-y-2 p-5 sm:p-6" aria-labelledby="directory-pricing-heading">
        <h2 id="directory-pricing-heading" className="text-base font-bold">قیمت پایه و مبلغ نهایی</h2>
        <p className="text-sm leading-7 text-muted">
          ثبت‌نام و ارسال درخواست رایگان است و اشتراک ماهانه ندارد. تعرفه‌ها
          به تومان‌اند. کارشناس پس از بررسی درخواست، شرح کار و مبلغ نهایی را
          در فاکتور همان سفارش می‌فرستد تا پیش از پرداخت بررسی کنید.
        </p>
      </section>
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
