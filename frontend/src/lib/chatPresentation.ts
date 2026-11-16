export function chatTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
export function chatListDate(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString() === new Date().toDateString()
    ? chatTime(value)
    : new Intl.DateTimeFormat("fa-IR", {
        month: "short",
        day: "numeric",
      }).format(date);
}
export function chatDay(value?: string | null): string {
  if (!value) return "پیام‌ها";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "پیام‌ها";
  if (date.toDateString() === new Date().toDateString()) return "امروز";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "دیروز";
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}
export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("") || "آ"
  );
}
export function imageAttachment(name?: string | null): boolean {
  return /\.(png|jpe?g|gif|webp|avif)(?:\?|$)/i.test(name || "");
}
