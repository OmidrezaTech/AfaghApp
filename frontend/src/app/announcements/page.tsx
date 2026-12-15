import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import PublicShell from "@/components/PublicShell";
import { getAnnouncements } from "@/lib/publicApi";
import { noticeDate, noticeStatus, noticeStatusLabels } from "@/lib/announcementSchedule";
import { faDate } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "اطلاعیه‌ها، ثبت‌نام‌ها و مهلت‌های مهم",
  description: "زمان شروع و پایان ثبت‌نام‌ها، آزمون‌ها و خبرهای مهم سامانه‌ها، همراه با منبع و لینک پیگیری.",
  alternates: { canonical: "/announcements" },
};

const noticeTones = {
  info: "text-accent bg-accent/10",
  success: "text-success bg-success/10",
  warn: "text-warn bg-warn/10",
  danger: "text-danger bg-danger/10",
};

export default async function AnnouncementsPage() {
  const notices = (await getAnnouncements()).filter((notice) => notice.sourceUrl);
  const now = Date.now();
  const active = notices.filter((notice) => noticeStatus(notice, now) !== "ended");
  const past = notices.filter((notice) => noticeStatus(notice, now) === "ended");

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold sm:text-4xl">اطلاعیه‌ها و مهلت‌های مهم</h1>
          <p className="text-sm leading-7 text-muted">زمان ثبت‌نام‌ها و خبرهای مهم سامانه‌ها را همراه با منبع و لینک پیگیری ببینید. ساعت‌ها به وقت تهران هستند.</p>
        </header>
        {notices.length ? (
          <div className="space-y-3">
            {[...active, ...past].map((notice) => {
              const status = noticeStatus(notice, now);
              return (
                <article key={notice.id} id={`notice-${notice.id}`} className="card flex scroll-mt-24 gap-3 p-4 target:border-accent sm:gap-4 sm:p-6">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${noticeTones[notice.level] ?? noticeTones.info}`}>
                    <Icon name="bell" size={19} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold">{notice.title}</h2>
                      <span className={`badge ${status === "ended" ? "bg-muted/10 text-muted" : noticeTones.info}`}>{noticeStatusLabels[status]}</span>
                    </div>
                    {(notice.startsAt || notice.deadlineAt) ? (
                      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        {notice.startsAt && (
                          <div className="flex gap-1"><dt>شروع</dt><dd><time dateTime={notice.startsAt}>{noticeDate(notice.startsAt)}</time></dd></div>
                        )}
                        {notice.deadlineAt && (
                          <div className="flex gap-1"><dt>پایان مهلت</dt><dd><time dateTime={notice.deadlineAt}>{noticeDate(notice.deadlineAt)}</time></dd></div>
                        )}
                      </dl>
                    ) : notice.publishedAt && (
                      <time className="block text-xs text-muted" dateTime={notice.publishedAt}>{faDate(notice.publishedAt)}</time>
                    )}
                    {notice.body && <p className="whitespace-pre-line break-words text-sm leading-7 text-muted">{notice.body}</p>}
                    <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
                      {notice.link && /^(?:\/(?![\/\\])|https?:\/\/)/i.test(notice.link) && (
                        <Link href={notice.link} className="text-link">
                          {notice.linkLabel || "اطلاعات بیشتر"} <Icon name="arrow" size={16} />
                        </Link>
                      )}
                      {notice.sourceUrl && (
                      <a href={notice.sourceUrl} className="text-link">
                        <Icon name="doc" size={16} /> {notice.sourceName || "مشاهدهٔ منبع"}
                      </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="card p-6 text-sm text-muted">هنوز اطلاعیه‌ای منتشر نشده است.</p>
        )}
      </div>
    </PublicShell>
  );
}
