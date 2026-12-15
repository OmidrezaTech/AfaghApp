"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import Icon from "@/components/Icon";

export interface Announcement {
  id: number;
  title: string;
  body: string;
  level: "info" | "success" | "warn" | "danger";
  link: string | null;
  linkLabel: string | null;
  isPublished: boolean;
  isPublic: boolean;
  publishedAt: string | null;
  sourceUrl?: string | null;
}

const TONE: Record<string, string> = {
  info: "border-accent/40 bg-accent/10 text-ink",
  success: "border-success/40 bg-success/10 text-ink",
  warn: "border-warn/40 bg-warn/10 text-ink",
  danger: "border-danger/40 bg-danger/10 text-ink",
};

const TONE_ICON: Record<string, string> = {
  info: "text-accent",
  success: "text-success",
  warn: "text-warn",
  danger: "text-danger",
};

/**
 * بنر اطلاعیه‌های عمومی برای کاربران واردشده.
 * جدیدترین اطلاعیه فعال نشان داده می‌شود و با رخداد real-time بلافاصله به‌روز می‌شود.
 */
export default function AnnouncementBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<number[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    api
      .get<Announcement[]>("/api/content/announcements")
      .then((notices) => setItems(notices.filter((notice) => !notice.sourceUrl)))
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNew = (d: { announcement?: Announcement }) => {
      if (!d?.announcement || d.announcement.sourceUrl) return;
      setItems((prev) => [
        d.announcement!,
        ...prev.filter((x) => x.id !== d.announcement!.id),
      ]);
      // اطلاعیه تازه باید دیده شود، پس از بستن قبلی دوباره باز شود
      setCollapsed(false);
      setDismissed((prev) => prev.filter((id) => id !== d.announcement!.id));
    };
    socket.on("announcement:new", onNew);
    return () => {
      socket.off("announcement:new", onNew);
    };
  }, []);

  // اطلاعیه‌هایی که کاربر بسته است نمایش داده نمی‌شوند
  const visible = items.filter((a) => !dismissed.includes(a.id));
  if (visible.length === 0) return null;

  const main = visible[0];
  const more = visible.slice(1);

  return (
    <div className="space-y-2">
      <div className={`rounded-xl border p-3 ${TONE[main.level] ?? TONE.info}`}>
        <div className="flex items-start gap-2.5">
          <Icon
            name="bell"
            size={18}
            className={`mt-0.5 shrink-0 ${TONE_ICON[main.level] ?? TONE_ICON.info}`}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold">{main.title}</span>
              <span
                className={`badge ${TONE_ICON[main.level] ?? TONE_ICON.info} bg-panel/50`}
              >
                اطلاعیه
              </span>
            </div>
            {main.body && (
              <p
                className={`text-xs leading-6 ${collapsed ? "line-clamp-1" : ""}`}
              >
                {main.body}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              {main.link && (
                <Link
                  href={main.link}
                  className="inline-flex items-center gap-1 text-[13px] font-bold text-accent hover:underline"
                >
                  {main.linkLabel ?? "مشاهده"}
                  <Icon name="forward" size={12} />
                </Link>
              )}
              {main.body.length > 120 && (
                <button
                  onClick={() => setCollapsed((v) => !v)}
                  className="text-[13px] text-muted hover:text-ink"
                >
                  {collapsed ? "بیشتر" : "کمتر"}
                </button>
              )}
              {more.length > 0 && (
                <span className="text-[13px] text-muted">
                  {more.length.toLocaleString("fa-IR")} اطلاعیه دیگر
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => setDismissed((p) => [...p, main.id])}
            className="shrink-0 text-muted transition-colors hover:text-ink"
            aria-label="بستن اطلاعیه"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      {more.length > 0 && (
        <details className="rounded-xl border border-line bg-panel p-3">
          <summary className="cursor-pointer text-[13px] font-bold text-muted">
            اطلاعیه‌های دیگر ({more.length.toLocaleString("fa-IR")})
          </summary>
          <ul className="mt-2 space-y-2">
            {more.map((a) => (
              <li
                key={a.id}
                className="flex items-start gap-2 text-[13px] leading-6"
              >
                <Icon
                  name="bell"
                  size={13}
                  className={`mt-1 shrink-0 ${TONE_ICON[a.level] ?? TONE_ICON.info}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-bold">{a.title}</span>
                  {a.body && <span className="text-muted"> — {a.body}</span>}
                </span>
                {a.link && (
                  <Link
                    href={a.link}
                    className="shrink-0 text-accent hover:underline"
                  >
                    {a.linkLabel ?? "مشاهده"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
