"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";
import type { ServiceRow } from "@/lib/publicApi";
import { money } from "@/lib/types";

export default function HomeExperience({
  services,
  artwork,
  announcements,
  children,
}: {
  services: ServiceRow[];
  artwork: ReactNode;
  announcements: ReactNode;
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<number | null>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const search = normalizeSearch(query);
  const isFiltered = Boolean(search) || category !== null;

  const availableItems = useMemo(() => services.flatMap((service) =>
    service.items.map((item) => ({
      ...item,
      category: service.name,
      categoryId: service.id,
      icon: serviceIcon(service.name),
      href: `/services/${service.slug}#service-${item.id}`,
      searchText: normalizeSearch(
        [item.name, item.description, service.name, service.description].join(" "),
      ),
    })),
  ), [services]);
  const searchExamples = services.flatMap((service) => service.items.slice(1, 2)).slice(0, 3);
  const matchingItems = availableItems.filter((item) =>
    (category === null || item.categoryId === category) && item.searchText.includes(search),
  );
  const visibleItems = isFiltered ? matchingItems : matchingItems.slice(0, 6);
  const focusCatalog = () => catalogHeading.current?.focus();
  const changeQuery = (value: string) => {
    setQuery(value);
    setCategory(null);
  };

  return (
    <main className="landing-home" id="main-content">
      <section className="wrap landing-intro" aria-labelledby="landing-title">
        <div className="landing-intro-grid">
          <div className="landing-intro-copy">
            <h1 id="landing-title">کار اداری‌تان را <span>از خانه راه بیندازید</span></h1>
            <p>
              از استعلام مالیاتی تا ثبت شرکت، خدمت‌تان را پیدا کنید و کار را به آفاق
              بسپارید. قیمت پایه را همان اول ببینید و نتیجه را از پنل پیگیری کنید.
            </p>
            <form
              className="landing-search"
              role="search"
              action="/services"
              onSubmit={(event) => {
                event.preventDefault();
                focusCatalog();
              }}
            >
              <label className="sr-only" htmlFor="home-service-search">جستجوی خدمات</label>
              <Icon name="search" size={21} />
              <input
                id="home-service-search"
                name="q"
                value={query}
                onChange={(event) => changeQuery(event.target.value)}
                placeholder="نام خدمت را جست‌وجو کنید"
                type="search"
                autoComplete="off"
              />
              <button type="submit" className="landing-button">جستجو</button>
            </form>
            {searchExamples.length > 0 && (
              <div className="landing-suggestions">
                <span>مثلاً</span>
                {searchExamples.map(({ name, id }) => (
                  <button type="button" key={id} onClick={() => {
                    changeQuery(name);
                    focusCatalog();
                  }}>
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {artwork}
        </div>
      </section>

      {announcements}

      <section className="wrap landing-catalog" id="services" aria-labelledby="landing-catalog-heading" data-scroll-reveal>
        <div className="landing-section-heading">
          <div>
            <h2 id="landing-catalog-heading" ref={catalogHeading} tabIndex={-1}>خدمات قابل سفارش</h2>
            <p>دستهٔ موردنظرتان را انتخاب کنید یا تعرفهٔ پایهٔ هر خدمت را ببینید.</p>
          </div>
          <Link href="/services" className="text-link">همهٔ خدمات <Icon name="arrow" size={17} /></Link>
        </div>

        {services.length > 0 && (
          <div className="landing-categories" role="group" aria-label="دسته‌های خدمات">
            <button type="button" aria-pressed={category === null && !search} onClick={() => {
              setQuery("");
              setCategory(null);
            }}>
              <span className="landing-icon"><Icon name="dashboard" size={22} /></span>
              همهٔ دسته‌ها
            </button>
            {services.map((service) => (
              <button type="button" key={service.id} aria-pressed={category === service.id} onClick={() => {
                setQuery("");
                setCategory(service.id);
              }}>
                <span className="landing-icon">
                  <Icon name={serviceIcon(service.name)} size={22} />
                </span>
                {service.name}
              </button>
            ))}
          </div>
        )}

        {isFiltered && (
          <p className="landing-result-count" role="status">
            {matchingItems.length.toLocaleString("fa-IR")} خدمت{search ? ` برای «${query.trim()}»` : " در این دسته"}
          </p>
        )}
        {visibleItems.length > 0 ? (
          <div className="landing-service-grid">
            {visibleItems.map((item) => (
              <article className="landing-service" key={item.id}>
                <div className="landing-service-main">
                  <span className="landing-icon"><Icon name={item.icon} size={22} /></span>
                  <div>
                    <small>{item.category}</small>
                    <h3>{item.name}</h3>
                  </div>
                </div>
                {item.description && <p>{item.description}</p>}
                <div className="landing-service-meta">
                  <span>قیمت پایه <strong>{money(item.price)}</strong></span>
                  <a href={item.href} className="text-link" aria-label={`جزئیات ${item.name}`}>
                    تعرفه و سفارش <Icon name="arrow" size={15} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="landing-empty">
            <Icon name={isFiltered ? "search" : "briefcase"} size={25} />
            <strong>{isFiltered ? "خدمتی پیدا نشد" : "فعلاً خدمتی در فهرست نیست"}</strong>
            <p>{search ? "نام کوتاه‌تر یا عنوان کلی خدمت را امتحان کنید." : "برای انتخاب خدمت می‌توانید از پشتیبانی راهنمایی بگیرید."}</p>
            <Link href="/contact" className="text-link">ارتباط با پشتیبانی <Icon name="arrow" size={16} /></Link>
          </div>
        )}
      </section>

      {children}
    </main>
  );
}
