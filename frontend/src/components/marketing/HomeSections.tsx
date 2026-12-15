import "server-only";

import Link from "next/link";
import Icon from "@/components/Icon";
import ContactDetails from "@/components/marketing/ContactDetails";
import HomeDetails from "@/components/marketing/HomeDetails";
import { FaqList } from "@/components/marketing/sections";
import { noticeDate, noticeStatus, noticeStatusLabels } from "@/lib/announcementSchedule";
import type { Announcement, BlogPost, SiteContent } from "@/lib/publicApi";

export function HomeNotices({ notices }: { notices: Announcement[] }) {
  const now = Date.now();
  const current = notices.filter((notice) => notice.sourceUrl && noticeStatus(notice, now) !== "ended").slice(0, 6);
  return (
    <section className="wrap landing-notices" aria-labelledby="landing-notices-heading" data-scroll-reveal>
      <div className="landing-section-heading">
        <h2 id="landing-notices-heading">اطلاعیه‌ها و مهلت‌های مهم</h2>
      </div>
      {current.length > 0 ? (
        <ul className="landing-notice-grid">
          {current.map((notice) => {
            const status = noticeStatus(notice, now);
            const date = status === "upcoming" ? notice.startsAt : notice.deadlineAt;
            return (
              <li key={notice.id}>
                <a href={`/announcements#notice-${notice.id}`} className="landing-notice">
                  <span className="landing-notice-meta">
                    <span className="landing-notice-status" data-status={status}>{noticeStatusLabels[status]}</span>
                    {date && (
                      <span>{status === "upcoming" ? "شروع " : "تا "}<time dateTime={date}>{noticeDate(date, true)}</time></span>
                    )}
                  </span>
                  <h3>{notice.title}</h3>
                  {notice.body && <p>{notice.body}</p>}
                </a>
              </li>
            );
          })}
        </ul>
      ) : <p className="landing-notice">فعلاً خبر تازه یا مهلت فعالی وجود ندارد.</p>}
      <div className="landing-notice-more">
        <Link href="/announcements" className="text-link" aria-label="اطلاعیه‌های بیشتر">
          اطلاعیه‌های بیشتر <Icon name="arrow" size={17} />
        </Link>
      </div>
    </section>
  );
}

export default function HomeSections({ stats, faq, posts, site }: {
  stats: { v: string; l: string }[];
  faq: { q: string; a: string }[];
  posts: BlogPost[];
  site: SiteContent;
}) {
  return (
    <>
      {posts.length > 0 && (
        <section className="wrap landing-guides" aria-labelledby="landing-guides-heading" data-scroll-reveal>
          <div className="landing-section-heading">
            <h2 id="landing-guides-heading">آموزش و راهنمای خدمات</h2>
            <Link href="/blog" className="text-link">همهٔ راهنماها <Icon name="arrow" size={17} /></Link>
          </div>
          <div className="landing-guide-grid">
            {posts.map((post) => (
              <article className="landing-guide" key={post.id}>
                {post.coverImage && /^(?:\/(?![\/\\])|https?:\/\/)/i.test(post.coverImage) && (
                  <img className="landing-guide-cover" src={post.coverImage} alt="" width={640} height={360} loading="lazy" decoding="async" />
                )}
                <span className="landing-guide-category"><Icon name="doc" size={16} /> {post.category}</span>
                <h3>{post.title}</h3>
                {post.excerpt && <p>{post.excerpt}</p>}
                <Link href={`/blog/${post.slug}`} className="text-link" aria-label={`مطالعهٔ ${post.title}`}>
                  مطالعهٔ راهنما <Icon name="arrow" size={16} />
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}

      <HomeDetails />

      {stats.length > 0 && (
        <section className="home-stats" aria-label="آمار فعالیت آفاق" data-scroll-reveal>
          <div className="wrap">
            {stats.map((stat) => (
              <div key={stat.l}>
                <strong>{stat.v}</strong>
                <span>{stat.l}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="home-section home-faq" id="faq" aria-labelledby="landing-faq-heading" data-scroll-reveal>
        <div className="wrap home-faq-grid">
          <aside className="landing-contact" aria-labelledby="landing-contact-heading">
            <h2 id="landing-contact-heading">تماس با ما</h2>
            <ContactDetails site={site} />
            <Link href="/contact" className="text-link">
              راه‌های ارتباط با پشتیبانی <Icon name="arrow" size={17} />
            </Link>
          </aside>
          <div>
            <h2 id="landing-faq-heading" className="sr-only">پرسش‌های متداول</h2>
            <FaqList items={faq} />
          </div>
        </div>
      </section>
    </>
  );
}
