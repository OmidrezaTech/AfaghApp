"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/Icon";
import {
  artFor,
  catalogEntries,
  catalogGroup,
  catalogGroups,
  categoryHref,
  numberFa,
  type CatalogEntry,
} from "@/lib/landingCatalog";
import type { ServiceRow } from "@/lib/publicApi";
import { normalizeSearch } from "@/lib/servicePresentation";

export function Price({ value }: { value: number }) {
  return value > 0 ? (
    <>
      <b>{numberFa(value)}</b> <small>تومان</small>
    </>
  ) : (
    <b>پس از بررسی</b>
  );
}

export function ServiceCard({
  item,
  compact = false,
}: {
  item: CatalogEntry;
  compact?: boolean;
}) {
  return (
    <article
      className={
        compact ? "af-service-card af-service-compact" : "af-service-card"
      }
      dir="rtl"
    >
      <Link
        href={item.href}
        prefetch={false}
        className="af-service-image"
        tabIndex={-1}
        aria-hidden="true"
      >
        <img
          src={item.image}
          alt=""
          width={350}
          height={350}
          loading="lazy"
          decoding="async"
        />
      </Link>
      <div className="af-service-body">
        {!compact && (
          <Link
            className="af-service-category"
            href={categoryHref(item.category)}
          >
            {item.category.name}
          </Link>
        )}
        <h3>
          <Link href={item.href} prefetch={false}>
            {item.name}
          </Link>
        </h3>
        {!compact && item.description && <p>{item.description}</p>}
        <div className="af-service-bottom">
          <span>
            <small>{item.price > 0 ? "تعرفه پایه" : "تعرفه"}</small>
            <Price value={item.price} />
          </span>
          <Link
            className="af-service-more"
            prefetch={false}
            aria-label={`جزئیات ${item.name}`}
            href={item.href}
          >
            {compact ? <Icon name="arrow" size={17} /> : "جزئیات"}
          </Link>
        </div>
      </div>
    </article>
  );
}

const slideDelay = 4000;

function movePopularRail(rail: HTMLDivElement, direction: -1 | 1) {
  const end = rail.clientWidth - rail.scrollWidth;
  const [first, second] = rail.children;
  if (end >= -1 || !second) return;

  if (direction === -1 && rail.scrollLeft <= end + 1) {
    rail.scrollTo({ left: 0, behavior: "instant" });
    return;
  }
  if (direction === 1 && rail.scrollLeft >= -1) {
    rail.scrollTo({ left: end, behavior: "instant" });
    return;
  }

  const distance = Math.abs(first.getBoundingClientRect().left - second.getBoundingClientRect().left);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  rail.scrollBy({ left: direction * distance, behavior: reduced ? "instant" : "smooth" });
}

export function PopularCarousel({
  title,
  entries,
}: {
  title: string;
  entries: CatalogEntry[];
}) {
  const section = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const container = section.current;
    const scroller = rail.current;
    if (!container || !scroller || entries.length < 2) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canHover = window.matchMedia("(hover: hover)");
    let timer: number | undefined;
    const observer = new IntersectionObserver(([visibility]) => {
      window.clearInterval(timer);
      if (!visibility.isIntersecting) return;

      timer = window.setInterval(() => {
        if (
          !document.hidden && !reduced.matches &&
          !container.matches(":focus-within") &&
          !(canHover.matches && container.matches(":hover"))
        ) {
          movePopularRail(scroller, -1);
        }
      }, slideDelay);
    });
    observer.observe(scroller);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [entries.length]);

  function move(direction: -1 | 1) {
    if (rail.current) movePopularRail(rail.current, direction);
  }

  if (!entries.length) return null;
  return (
    <section className="af-popular" aria-labelledby={id} ref={section}>
      <div className="af-wrap">
        <div className="af-popular-head">
          <div>
            <span className="af-kicker">انتخاب‌های پیشنهادی</span>
            <h2 id={id}>{title}</h2>
          </div>
          <div className="af-carousel-controls">
            <button
              onClick={() => move(-1)}
              type="button"
              aria-label="اسلاید بعدی"
            >
              ‹
            </button>
            <button
              onClick={() => move(1)}
              type="button"
              aria-label="اسلاید قبلی"
            >
              ›
            </button>
          </div>
        </div>
        <div
          className="af-popular-rail"
          ref={rail}
          dir="rtl"
          tabIndex={0}
          aria-label={title}
          onKeyDown={(event) => {
            if (
              event.target !== event.currentTarget ||
              !["ArrowLeft", "ArrowRight"].includes(event.key)
            )
              return;
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }}
        >
          {entries.map((item) => (
            <ServiceCard item={item} key={item.id} compact />
          ))}
        </div>
      </div>
    </section>
  );
}

export function CategoryTile({ category }: { category: ServiceRow }) {
  return (
    <article className="af-category-tile">
      <img
        src={artFor(category)}
        width={350}
        height={350}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <div>
        <h3>
          <Link href={categoryHref(category)}>{category.name}</Link>
        </h3>
        <p>
          {category.description ||
            `${numberFa(category.items.length)} ریزخدمت در این دسته`}
        </p>
        <Link className="af-text-link" href={categoryHref(category)}>
          مشاهده خدمات <Icon name="arrow" size={15} />
        </Link>
      </div>
    </article>
  );
}

export function CatalogSidebar({
  categories,
  current,
}: {
  categories: ServiceRow[];
  current?: string;
}) {
  return (
    <aside className="af-catalog-sidebar">
      <h2>دسته‌بندی خدمات</h2>
      <nav aria-label="دسته‌های خدمات">
        <Link href="/services" aria-current={!current ? "page" : undefined}>
          همه دسته‌بندی‌ها
        </Link>
        {categories.map((category) => (
          <Link
            key={category.id}
            aria-current={current === category.slug ? "page" : undefined}
            href={categoryHref(category)}
          >
            {category.name}
            <span>{numberFa(category.items.length)}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}

export default function AfCatalog({
  categories,
  title,
  text,
  initialQuery = "",
  catalogue = false,
}: {
  categories: ServiceRow[];
  title: string;
  text?: string;
  initialQuery?: string;
  catalogue?: boolean;
}) {
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState(initialQuery);
  const input = useId();
  const groups = catalogGroups.filter(
    (candidate) =>
      candidate.key !== "registration" &&
      categories.some(
        (category) => catalogGroup(category).key === candidate.key,
      ),
  );
  const needle = normalizeSearch(query);
  const results = catalogEntries(categories).filter(
    (entry) =>
      (group === "all" || entry.group.key === group) &&
      normalizeSearch(
        `${entry.name} ${entry.description} ${entry.category.name} ${entry.group.label}`,
      ).includes(needle),
  );
  const categoryCards = catalogue && !needle && group === "all";
  const h = catalogue ? <h1>{title}</h1> : <h2>{title}</h2>;
  return (
    <section
      id="services"
      className={`af-directory${catalogue ? " af-directory-catalogue" : " af-wrap af-section"}`}
    >
      <div className="af-directory-intro">
        <div>
          <span className="af-kicker">پیشخوان خدمات آفاق</span>
          {h}
          {text && <p>{text}</p>}
        </div>
        {!catalogue && (
          <Link className="af-btn af-btn-outline" href="/services">
            فهرست کامل خدمات <Icon name="arrow" size={17} />
          </Link>
        )}
        <label className="af-search" htmlFor={input}>
          <Icon name="search" size={21} />
          <span className="sr-only">جستجوی خدمت</span>
          <input
            id={input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجوی خدمت یا سامانه؛ مثلاً تعویض پلاک"
          />
        </label>
      </div>
      <div className="af-catalog-layout">
        {catalogue && <CatalogSidebar categories={categories} />}
        <div className="af-catalog-results">
          <div className="af-filter-tags" aria-label="فیلتر دسته">
            <button
              type="button"
              aria-pressed={group === "all"}
              onClick={() => setGroup("all")}
            >
              همه دسته‌ها
            </button>
            {groups.map((choice) => (
              <button
                type="button"
                key={choice.key}
                aria-pressed={group === choice.key}
                onClick={() => setGroup(choice.key)}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <p className="af-result-count" role="status">
            {categoryCards
              ? `${numberFa(categories.length)} دسته خدمات`
              : `${numberFa(results.length)} خدمت`}
          </p>
          {categoryCards && categories.length > 0 ? (
            <div className="af-category-grid">
              {categories.map((category) => (
                <CategoryTile key={category.id} category={category} />
              ))}
            </div>
          ) : results.length ? (
            <div className="af-service-grid">
              {results.map((item) => (
                <ServiceCard item={item} key={item.id} />
              ))}
            </div>
          ) : (
            <div className="af-empty">
              <Icon name="search" size={25} />
              <p>
                {categories.length
                  ? "خدمتی با این فیلترها پیدا نشد."
                  : "فهرست خدمات فعلاً در دسترس نیست."}
              </p>
              {categories.length > 0 && (
                <button
                  className="af-btn af-btn-outline"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setGroup("all");
                  }}
                >
                  نمایش همه خدمات
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
