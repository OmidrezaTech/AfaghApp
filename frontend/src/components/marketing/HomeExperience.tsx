"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";
import ServiceJourney from "@/components/marketing/ServiceJourney";
import { normalizeSearch, serviceIcon } from "@/lib/servicePresentation";
import type { ServiceRow } from "@/lib/publicApi";
import { money } from "@/lib/types";

export function RequestPreview() {
  return (
    <div
      className="request-preview"
      aria-label="نمای نمونهٔ پیگیری درخواست؛ اطلاعات نمایشی"
    >
      <div className="preview-orbit preview-orbit-one" aria-hidden="true" />
      <div className="preview-orbit preview-orbit-two" aria-hidden="true" />
      <div className="preview-topline">
        <span className="preview-spark">
          <Icon name="sparkles" size={20} />
        </span>
        <span>یک کار کمتر، یک خیال آسوده‌تر.</span>
      </div>
      <div className="preview-window">
        <div className="preview-window-bar">
          <span>درخواست من</span>
          <span className="preview-demo-label">نمای نمونه</span>
          <span className="preview-window-dots" aria-hidden="true">
            •••
          </span>
        </div>
        <div className="preview-order-heading">
          <span className="service-icon">
            <Icon name="receipt" size={25} />
          </span>
          <div>
            <strong>انجام امور مالیاتی</strong>
            <span>همهٔ مراحل، همین‌جا</span>
          </div>
          <span className="preview-status">در حال انجام</span>
        </div>
        <div className="preview-timeline">
          {["ثبت درخواست", "بررسی و فاکتور", "انجام کار", "تحویل نتیجه"].map(
            (step, index) => (
              <div
                key={step}
                className={
                  index < 2 ? "is-done" : index === 2 ? "is-current" : ""
                }
              >
                <span>
                  {index < 2 ? (
                    <Icon name="check" size={13} />
                  ) : (
                    (index + 1).toLocaleString("fa-IR")
                  )}
                </span>
                <small>{step}</small>
              </div>
            ),
          )}
        </div>
        <div className="preview-message">
          <span className="preview-avatar">آ</span>
          <div>
            <strong>اپراتور آفاق</strong>
            <p>
              مدارک دریافت شد. از همین‌جا شما را در جریان مراحل کار می‌گذارم.
            </p>
            <span>نمونهٔ گفتگوی سفارش</span>
          </div>
        </div>
        <div className="preview-document">
          <span>
            <Icon name="doc" size={20} />
          </span>
          <div>
            <strong>مدارک درخواست</strong>
            <small>در گفتگوی شما در دسترس است</small>
          </div>
          <Icon name="check" size={17} />
        </div>
        <div className="preview-composer">
          <Icon name="clip" size={18} />
          <span>پیام و مدارک، در یک گفتگو</span>
          <span className="preview-send">
            <Icon name="send" size={16} />
          </span>
        </div>
      </div>
      <div className="preview-float">
        <span>
          <Icon name="lock" size={19} />
        </span>
        <div>
          <strong>اول فاکتور، بعد پرداخت</strong>
          <small>هزینه را پیش از شروع بررسی کنید</small>
        </div>
        <Icon name="check" size={16} />
      </div>
      <span className="preview-caption">نمایشی از تجربهٔ شما در آفاق</span>
    </div>
  );
}

export default function HomeExperience({
  services,
  children,
}: {
  services: ServiceRow[];
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const catalog = useRef<HTMLElement>(null);
  const search = normalizeSearch(query);
  const filtered = services.filter((service) =>
    normalizeSearch(
      [
        service.name,
        service.description,
        ...service.items.map((item) => item.name),
      ].join(" "),
    ).includes(search),
  );

  return (
    <main className="home-experience">
      <section className="home-hero">
        <div className="wrap home-hero-grid">
          <div className="home-hero-copy">
            <span className="home-eyebrow">
              <span className="status-dot" />
              خدمات اداری، با خیال آسوده
            </span>
            <h1>
              کارهای اداری را بسپارید.
              <br />
              <span>به زندگی‌تان برسید.</span>
            </h1>
            <p>
              از انتخاب خدمت تا دریافت نتیجه، آفاق همراه شماست. با متخصص گفتگو
              کنید، هزینه را پیش از شروع ببینید و تمام مراحل را یک‌جا دنبال
              کنید.
            </p>
            <form
              className="hero-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                catalog.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "start",
                });
              }}
            >
              <Icon name="search" size={22} />
              <label className="sr-only" htmlFor="home-service-search">
                جستجوی خدمات
              </label>
              <input
                id="home-service-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="چه کاری می‌خواهید انجام دهید؟"
                type="search"
                autoComplete="off"
              />
              <button
                type="submit"
                className="btn-primary"
                aria-label="جستجو در خدمات"
              >
                <Icon name="arrow" size={20} />
              </button>
            </form>
            <div className="hero-suggestions">
              <span>مثلاً:</span>
              {(services.length
                ? services.slice(0, 3).map((service) => service.name)
                : ["امور مالیاتی", "خدمات خودرو", "ثبت شرکت"]
              ).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setQuery(name);
                    catalog.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                >
                  {name}
                  <Icon name="forward" size={12} />
                </button>
              ))}
            </div>
            <div className="hero-actions">
              <Link href="/login" className="btn-primary btn-lg">
                ثبت اولین درخواست
                <Icon name="arrow" size={17} />
              </Link>
              <a href="#workflow" className="hero-how">
                <span>
                  <Icon name="play" size={13} />
                </span>
                آفاق چطور کار می‌کند؟
              </a>
            </div>
            <div className="hero-reassurance">
              <Icon name="check" size={15} />
              فاکتور قبل از پرداخت<span aria-hidden="true">·</span>
              <Icon name="check" size={15} />
              پیگیری از پنل شما
            </div>
          </div>
          <RequestPreview />
        </div>
      </section>

      <div className="home-trust-strip">
        <div className="wrap">
          {[
            {
              icon: "receipt",
              title: "هزینهٔ روشن",
              body: "فاکتور پیش از شروع کار",
            },
            {
              icon: "chat",
              title: "ارتباط مستقیم",
              body: "گفتگوی اختصاصی هر درخواست",
            },
            {
              icon: "archive",
              title: "همه‌چیز در دسترس",
              body: "مدارک، پیام‌ها و نتیجه در یک جا",
            },
          ].map((item) => (
            <div key={item.title}>
              <Icon name={item.icon} size={24} />
              <span>
                <strong>{item.title}</strong>
                <small>{item.body}</small>
              </span>
            </div>
          ))}
        </div>
      </div>

      <section
        className="home-section service-discovery"
        id="services"
        ref={catalog}
      >
        <div className="wrap">
          <div className="home-section-heading">
            <div>
              <span className="eyebrow">از اینجا شروع کنید</span>
              <h2>برای هر کار، یک راه ساده.</h2>
              <p>
                دستهٔ موردنظرتان را انتخاب کنید؛ جزئیات و نرخ پایه را همان‌جا
                ببینید.
              </p>
            </div>
            <Link className="text-link" href="/services">
              همهٔ خدمات
              <Icon name="arrow" size={17} />
            </Link>
          </div>
          {query && (
            <div className="search-results-heading" role="status">
              <span>
                {filtered.length.toLocaleString("fa-IR")} دسته برای «{query}»
              </span>
              <button
                type="button"
                className="btn-quiet btn-sm"
                onClick={() => setQuery("")}
              >
                پاک کردن جستجو
                <Icon name="x" size={14} />
              </button>
            </div>
          )}
          {filtered.length ? (
            <div className="home-services-grid">
              {filtered.map((service, index) => (
                <Link
                  className={`discovery-card discovery-tone-${index % 4}`}
                  href={`/services/${service.slug}`}
                  key={service.id}
                >
                  <div className="discovery-card-top">
                    <span className="service-icon">
                      <Icon name={serviceIcon(service.name)} size={25} />
                    </span>
                    <span className="discovery-arrow">
                      <Icon name="arrow" size={18} />
                    </span>
                  </div>
                  <h3>{service.name}</h3>
                  <p>
                    {service.items.length
                      ? service.items
                          .slice(0, 3)
                          .map((item) => item.name)
                          .join("، ")
                      : service.description || "جزئیات این دسته را ببینید"}
                  </p>
                  <div className="discovery-card-bottom">
                    <span>
                      {service.items.length.toLocaleString("fa-IR")} خدمت
                    </span>
                    {service.items.length > 0 && (
                      <span>
                        از{" "}
                        <strong>
                          {money(
                            Math.min(
                              ...service.items.map((item) => item.price),
                            ),
                          )}
                        </strong>
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="discovery-empty">
              <Icon name={search ? "search" : "briefcase"} size={28} />
              <h3>
                {search
                  ? "خدمتی با این عبارت پیدا نشد"
                  : "انتخاب خدمت از پنل آفاق"}
              </h3>
              <p>
                {search
                  ? "نام کوتاه‌تر یا عنوان کلی خدمت را امتحان کنید."
                  : "برای مشاهدهٔ خدمات در دسترس و ثبت درخواست، وارد حساب خود شوید."}
              </p>
              <Link
                href={search ? "/services" : "/login"}
                className="btn-ghost"
              >
                {search ? "مشاهدهٔ فهرست خدمات" : "ورود به آفاق"}
                <Icon name="arrow" size={16} />
              </Link>
            </div>
          )}
          <div className="service-help">
            <span>
              <Icon name="headset" size={19} />
              مطمئن نیستید کدام خدمت مناسب شماست؟
            </span>
            <Link href="/contact">
              با ما در ارتباط باشید
              <Icon name="forward" size={15} />
            </Link>
          </div>
        </div>
      </section>

      <ServiceJourney />

      {children}
    </main>
  );
}
