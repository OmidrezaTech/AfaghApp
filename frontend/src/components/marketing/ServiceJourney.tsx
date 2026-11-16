"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

const STEPS = [
  {
    icon: "briefcase",
    title: "شما بگویید چه کاری دارید",
    subtitle: "انتخاب خدمت",
    body: "خدمت را انتخاب کنید و درخواست بدهید. توضیح مسئله و مدارک را در گفتگوی همان درخواست می‌فرستید؛ لازم نیست از همان ابتدا همهٔ جزئیات را بدانید.",
    note: "از خدمات خودرو و مالیات تا امور ثبتی",
    status: "آمادهٔ ثبت",
  },
  {
    icon: "chat",
    title: "با اپراتور، مستقیم هماهنگ کنید",
    subtitle: "گفتگو و مدارک",
    body: "پس از پذیرش درخواست، با اپراتور گفتگو کنید. پیام‌ها و فایل‌ها کنار همان کار می‌مانند تا برای پیدا کردن یک مدرک یا پاسخ، بین چند پیام‌رسان نگردید.",
    note: "گفتگوی جداگانه برای هر درخواست",
    status: "در حال بررسی",
  },
  {
    icon: "receipt",
    title: "اول جزئیات هزینه را ببینید",
    subtitle: "فاکتور و پرداخت",
    body: "اپراتور پس از بررسی، فاکتور را می‌فرستد. اقلام و مبلغ را بخوانید، سؤال‌هایتان را بپرسید و سپس از کیف پول پرداخت کنید. گردش حساب هم در پنل شما در دسترس است.",
    note: "ثبت درخواست به‌تنهایی پرداختی ندارد",
    status: "در انتظار تأیید شما",
  },
  {
    icon: "check",
    title: "نتیجه را بگیرید و بررسی کنید",
    subtitle: "تحویل و تأیید",
    body: "نتیجه و فایل‌های کار را در همان گفتگو تحویل بگیرید. بعد از بررسی، انجام کار را تأیید کنید و امتیاز بدهید. اگر مشکلی بود، از درخواست پشتیبانی و مسیر بررسی اختلاف استفاده کنید.",
    note: "سابقهٔ کار در آرشیو شما باقی می‌ماند",
    status: "آمادهٔ تحویل",
  },
];

function JourneyScene({ step }: { step: number }) {
  return (
    <figure
      className="story-scene"
      aria-label={`نمایش مراحل یک درخواست؛ ${STEPS[step].subtitle}`}
    >
      <div className="story-scene-top">
        <span className="story-scene-mark">
          <Icon name="briefcase" size={23} />
        </span>
        <span>
          <strong>درخواست من</strong>
          <small>پیگیری امور مالیاتی</small>
        </span>
        <span className="story-scene-status">{STEPS[step].status}</span>
      </div>
      <div className="story-scene-body" key={step}>
        {step === 0 && (
          <>
            <span className="story-scene-kicker">
              از یک انتخاب ساده شروع می‌شود
            </span>
            <h3>چه خدمتی نیاز دارید؟</h3>
            <div className="story-service-list">
              {["امور مالیاتی", "خدمات خودرو", "امور ثبتی"].map((name, i) => (
                <div key={name} data-selected={i === 0}>
                  <Icon name={["receipt", "car", "building"][i]} size={21} />
                  <span>{name}</span>
                  <i>{i === 0 && <Icon name="check" size={12} />}</i>
                </div>
              ))}
            </div>
            <span className="story-mock-action">
              ثبت درخواست
              <Icon name="arrow" size={18} />
            </span>
          </>
        )}
        {step === 1 && (
          <>
            <span className="story-chat-person">
              <span>آ</span>
              <span>
                <strong>اپراتور آفاق</strong>
                <small>گفتگوی اختصاصی درخواست شما</small>
              </span>
            </span>
            <div className="story-bubble">
              سلام، برای بررسی اظهارنامه چه مدارکی لازم است؟
            </div>
            <div className="story-bubble is-operator">
              سلام، مدارک را همین‌جا بفرستید تا بررسی کنم و مراحل کار را توضیح
              بدهم.
            </div>
            <div className="story-file">
              <Icon name="doc" size={24} />
              <span>
                <strong>مدارک درخواست.pdf</strong>
                <small>در گفتگوی همین درخواست</small>
              </span>
              <Icon name="check" size={18} />
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <span className="story-scene-kicker">
              هزینه و اقلام، روشن و قابل بررسی
            </span>
            <h3>فاکتور درخواست</h3>
            <div className="story-invoice-row">
              <span>بررسی مدارک و پیگیری</span>
              <strong>۲۴۰٬۰۰۰</strong>
            </div>
            <div className="story-invoice-row">
              <span>مبلغ فاکتور</span>
              <strong>
                ۲۴۰٬۰۰۰ <small>تومان</small>
              </strong>
            </div>
            <p className="story-invoice-note">
              <Icon name="info" size={19} />
              پیش از پرداخت، فاکتور را بررسی می‌کنید.
            </p>
            <span className="story-mock-action">
              <Icon name="wallet" size={19} />
              پرداخت از کیف پول
            </span>
          </>
        )}
        {step === 3 && (
          <>
            <span className="story-result-check">
              <Icon name="check" size={31} />
            </span>
            <h3>نتیجهٔ کار آماده است</h3>
            <p className="story-result-copy">
              فایل نتیجه را دریافت و بررسی کنید؛ سپس انجام کار را تأیید کنید.
            </p>
            <div className="story-file">
              <Icon name="doc" size={24} />
              <span>
                <strong>نتیجهٔ بررسی.pdf</strong>
                <small>همراه با توضیحات اپراتور</small>
              </span>
              <Icon name="download" size={19} />
            </div>
            <div
              className="story-rating"
              aria-label="امکان ثبت امتیاز پس از تحویل"
            >
              {Array.from({ length: 5 }, (_, i) => (
                <Icon name="star" key={i} size={22} />
              ))}
              <span>تجربه‌تان را ثبت کنید</span>
            </div>
          </>
        )}
      </div>
      <figcaption>
        <span>{(step + 1).toLocaleString("fa-IR")} / ۴</span>یک درخواست؛
        پیام‌ها، مدارک و نتیجه در کنار هم.
      </figcaption>
    </figure>
  );
}

export default function ServiceJourney() {
  const stage = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduced(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    sync();
    preference.addEventListener("change", sync);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.22 },
    );
    if (stage.current) observer.observe(stage.current);
    const visibility = () => setPageVisible(!document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      preference.removeEventListener("change", sync);
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (!playing || !visible || !pageVisible || reduced) return;
    const timer = setTimeout(() => {
      if (step === STEPS.length - 1) setPlaying(false);
      else setStep((value) => value + 1);
    }, 6200);
    return () => clearTimeout(timer);
  }, [step, playing, visible, pageVisible, reduced]);
  const current = STEPS[step];
  return (
    <section className="home-section home-workflow service-story" id="workflow">
      <div className="wrap">
        <div className="home-section-heading">
          <div>
            <span className="eyebrow">از اولین انتخاب تا آخرین پیگیری</span>
            <h2>کار شما، مرحله به مرحله روشن است.</h2>
            <p>مسیر یک درخواست را ببینید و هر مرحله را خودتان انتخاب کنید.</p>
          </div>
        </div>
        <div className="service-story-grid">
          <div
            className="story-chapters"
            role="group"
            aria-label="مراحل انجام درخواست"
          >
            {STEPS.map((item, index) => (
              <button
                key={item.title}
                type="button"
                className="story-chapter"
                aria-pressed={step === index}
                aria-controls="request-story-scene"
                onClick={() => {
                  setStep(index);
                  setPlaying(false);
                }}
              >
                <span className="story-step-number">
                  {(index + 1).toLocaleString("fa-IR")}
                </span>
                <span>
                  <small>{item.subtitle}</small>
                  <strong>{item.title}</strong>
                  <span className="story-chapter-copy">{item.body}</span>
                </span>
                <Icon name="forward" size={18} />
              </button>
            ))}
          </div>
          <div ref={stage} className="story-stage" id="request-story-scene">
            <div className="story-stage-toolbar">
              <div className="story-stage-label">
                <span className="status-dot" />
                نمایش مسیر یک درخواست
              </div>
              {!reduced && (
                <button
                  type="button"
                  className="story-play btn-quiet"
                  aria-pressed={playing}
                  onClick={() => {
                    if (!playing && step === 3) setStep(0);
                    setPlaying((value) => !value);
                  }}
                >
                  <Icon name={playing ? "pause" : "play"} size={17} />
                  {playing ? "توقف نمایش" : "پخش مراحل"}
                </button>
              )}
            </div>
            <p className="story-mobile-explanation">{current.body}</p>
            <JourneyScene step={step} />
            <p className="story-stage-note">
              <Icon name={current.icon} size={19} />
              {current.note}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
