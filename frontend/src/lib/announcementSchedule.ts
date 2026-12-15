import type { Announcement } from "./publicApi";

const timeZone = "Asia/Tehran";
const dateFormat = new Intl.DateTimeFormat("fa-IR", {
  timeZone, year: "numeric", month: "long", day: "numeric",
});
const shortDateFormat = new Intl.DateTimeFormat("fa-IR", {
  timeZone, month: "long", day: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("fa-IR", {
  timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const inputFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function tehranDateTimeInput(iso: string | null) {
  if (!iso) return "";
  const parts = Object.fromEntries(inputFormat.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

export function noticeDate(iso: string, short = false) {
  const date = new Date(iso);
  const localTime = tehranDateTimeInput(iso).split("T")[1];
  const day = (short ? shortDateFormat : dateFormat).format(date);
  if (localTime === "00:00:00" || localTime === "23:59:59") return day;
  return `${day}، ساعت ${timeFormat.format(date)}`;
}

export function noticeStatus(notice: Pick<Announcement, "startsAt" | "deadlineAt">, now: number) {
  if (notice.deadlineAt && Date.parse(notice.deadlineAt) <= now) return "ended";
  if (notice.startsAt && Date.parse(notice.startsAt) > now) return "upcoming";
  return notice.deadlineAt ? "active" : "news";
}

export const noticeStatusLabels = {
  active: "در جریان",
  upcoming: "به‌زودی",
  ended: "مهلت گذشته",
  news: "خبر",
};
