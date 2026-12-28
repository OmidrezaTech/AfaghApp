import Link from "next/link";
import Icon from "@/components/Icon";
import AfCatalog, { PopularCarousel } from "./AfCatalog";
import AfJourney from "./AfJourney";
import { popularEntries } from "@/lib/landingCatalog";
import {
  defaultProps,
  type BlockType,
  type LandingProps,
  type Question,
} from "@/lib/landingContent";
import type {
  Announcement,
  BlogPost,
  ServiceRow,
  SiteContent,
} from "@/lib/publicApi";

export type LandingContext = {
  categories: ServiceRow[];
  site: SiteContent;
  notices: Announcement[];
  posts: BlogPost[];
};

export function FaqList({
  questions,
  firstOpen = false,
}: {
  questions: Question[];
  firstOpen?: boolean;
}) {
  return (
    <div className="af-faq-list">
      {questions.map(({ q, a }, index) => (
        <details key={index} open={(firstOpen && index === 0) || undefined}>
          <summary>
            {q}
            <span aria-hidden="true">+</span>
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}

function HeadingLink({
  title,
  href,
  label,
}: {
  title: string;
  href: string;
  label: string;
}) {
  return (
    <div className="af-heading-line">
      <h2>{title}</h2>
      <Link className="af-text-link" href={href}>
        {label} <Icon name="arrow" size={17} />
      </Link>
    </div>
  );
}

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? null
    : new Intl.DateTimeFormat("fa-IR", {
        dateStyle: "medium",
        timeZone: "Asia/Tehran",
      }).format(date);
}

export const defaultHeroImage = "/landing/operator-1080.webp";

export function renderLandingBlock(
  type: BlockType,
  input: LandingProps,
  context: LandingContext,
) {
  const props = { ...defaultProps(type), ...input };
  const title = props.title || defaultProps(type).title || "";
  switch (type) {
    case "Hero": {
      const image = props.image || defaultHeroImage;
      return (
        <section className="af-hero">
          <div className="af-wrap af-hero-layout">
            <div className="af-hero-copy">
              {props.kicker && (
                <span className="af-hero-kicker">
                  <i />
                  {props.kicker}
                </span>
              )}
              <h1>{title}</h1>
              {props.subtitle && (
                <p className="af-hero-phrase">{props.subtitle}</p>
              )}
              {props.text && (
                <p className="af-hero-description">{props.text}</p>
              )}
              <div className="af-hero-actions">
                <Link className="af-btn af-btn-primary" href="/services">
                  {props.primaryLabel || "شروع سفارش"}
                  <Icon name="arrow" size={19} />
                </Link>
                <Link className="af-btn af-btn-outline" href="/login?track=1">
                  <Icon name="box" size={19} />
                  {props.secondaryLabel || "پیگیری سفارش"}
                </Link>
              </div>
              <form className="af-hero-search" action="/services" method="get">
                <Icon name="search" size={20} />
                <input
                  type="search"
                  name="q"
                  aria-label="جستجوی خدمت"
                  placeholder="به دنبال چه خدمتی هستید؟"
                />
                <button type="submit" aria-label="جستجو">
                  جستجو
                </button>
              </form>
              <div className="af-hero-benefits" aria-label="راهنمای استفاده از آفاق">
                <Link href="/faq">
                  <Icon name="wallet" size={19} /> بررسی فاکتور پیش از پرداخت
                </Link>
                <Link href="/contact">
                  <Icon name="chat" size={19} /> ارتباط با پشتیبانی
                </Link>
              </div>
            </div>
            <figure className="af-hero-art">
              <div className="af-hero-photo">
                <img
                  src={image}
                  alt={props.imageAlt || "کارشناس خدمات آفاق"}
                  srcSet={
                    image === defaultHeroImage
                      ? "/landing/operator-600.webp 600w, /landing/operator-1080.webp 1080w"
                      : undefined
                  }
                  sizes="(max-width: 760px) calc(100vw - 32px), 540px"
                  width={1080}
                  height={720}
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
              <figcaption>
                <span className="af-hero-art-icon">
                  <Icon name="headset" size={21} />
                </span>
                <span>
                  <b>پشتیبانی سفارش</b>
                  <small>گفت‌وگو در پروندهٔ درخواست</small>
                </span>
              </figcaption>
            </figure>
          </div>
        </section>
      );
    }
    case "Popular":
      return (
        <PopularCarousel
          title={title}
          entries={popularEntries(context.categories, props.featured)}
        />
      );
    case "Directory":
      return (
        <AfCatalog
          title={title}
          text={props.text}
          categories={context.categories}
        />
      );
    case "Journey":
      return (
        <AfJourney title={title} text={props.text} steps={props.steps ?? []} />
      );
    case "Notices":
      return (
        <section className="af-wrap af-section" id="notices">
          <HeadingLink
            title={title}
            href="/announcements"
            label="همه اطلاعیه‌ها"
          />
          {context.notices.length ? (
            <div className="af-notices-grid">
              {context.notices.slice(0, 6).map((notice) => (
                <article key={notice.id}>
                  <div className="af-notice-icon">
                    <Icon name="bell" size={19} />
                  </div>
                  <div>
                    <h3>{notice.title}</h3>
                    {notice.deadlineAt ? (
                      <small>
                        مهلت ثبت‌نام {displayDate(notice.deadlineAt)}
                      </small>
                    ) : notice.publishedAt ? (
                      <small>{displayDate(notice.publishedAt)}</small>
                    ) : null}
                    <p>{notice.body}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="af-lead">
              اطلاعیه‌های ثبت‌نام، زمان‌بندی و تغییرات سامانه‌ها در این بخش
              منتشر می‌شوند.
            </p>
          )}
        </section>
      );
    case "Guides":
      return (
        <section className="af-wrap af-section" id="guides">
          <HeadingLink title={title} href="/blog" label="همه راهنماها" />
          <div className="af-guides-grid">
            {context.posts.slice(0, 3).map((post) => (
              <article key={post.id}>
                {post.coverImage &&
                  post.coverImage.startsWith("/") &&
                  !post.coverImage.startsWith("//") && (
                    <img
                      src={post.coverImage}
                      width={480}
                      height={270}
                      alt=""
                      loading="lazy"
                    />
                  )}
                <span>{post.category}</span>
                <h3>
                  <Link href={`/blog/${encodeURIComponent(post.slug)}`}>
                    {post.title}
                  </Link>
                </h3>
                <p>{post.excerpt}</p>
                <Link
                  className="af-text-link"
                  href={`/blog/${encodeURIComponent(post.slug)}`}
                >
                  خواندن راهنما <Icon name="arrow" size={16} />
                </Link>
              </article>
            ))}
          </div>
        </section>
      );
    case "Faq":
      return (
        <section id="faq" className="af-faq af-section">
          <div className="af-wrap af-faq-layout">
            <div>
              <span className="af-kicker">پیش از شروع سفارش</span>
              <h2>{title}</h2>
              <p className="af-lead">{props.text}</p>
              <Link className="af-btn af-btn-outline" href="/faq">
                مشاهده همه سوالات <Icon name="arrow" size={17} />
              </Link>
              <div className="af-faq-contact">
                <Icon name="headset" size={23} />
                <div>
                  <b>تماس با ما</b>
                  {context.site.phone && (
                    <a href={`tel:${context.site.phone}`} dir="ltr">
                      {context.site.phone}
                    </a>
                  )}
                  {context.site.email && (
                    <a href={`mailto:${context.site.email}`}>
                      {context.site.email}
                    </a>
                  )}
                  <Link className="af-text-link" href="/contact">
                    راه‌های ارتباطی
                  </Link>
                </div>
              </div>
            </div>
            <FaqList
              questions={(props.questions ?? []).slice(0, 6)}
              firstOpen
            />
          </div>
        </section>
      );
  }
}
