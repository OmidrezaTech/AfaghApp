import type { Href } from "expo-router";

type OfficeSection = { label: string; href: Href; permission: string; also?: string };

export const officeSections = {
  orders: { label: "سفارش‌ها", href: "/office/admin/orders", permission: "orders" },
  chats: { label: "گفتگوهای سفارش", href: "/office/admin/chats", permission: "chats" },
  users: { label: "کاربران", href: "/office/admin/users", permission: "users" },
  staff: { label: "کارمندان", href: "/office/admin/staff", permission: "staff" },
  institutes: { label: "مؤسسه‌ها", href: "/office/admin/institutes", permission: "institutes" },
  payments: { label: "مالی و تسویه", href: "/office/admin/payments", permission: "finance" },
  cards: { label: "کارت‌های واریز", href: "/office/admin/deposit-cards", permission: "deposit_cards", also: "finance" },
  catalog: { label: "نرخنامه", href: "/office/admin/rate-card", permission: "services" },
  arbitration: { label: "داوری", href: "/office/admin/arbitration", permission: "arbitration" },
  complaints: { label: "شکایت‌های پشتیبانی", href: "/office/support/complaints", permission: "complaints" },
  blog: { label: "مدیریت وبلاگ", href: "/office/admin/blog", permission: "content" },
  announcements: { label: "مدیریت اطلاعیه‌ها", href: "/office/admin/announcements", permission: "content" },
  settings: { label: "تنظیمات سامانه", href: "/office/admin/settings", permission: "settings" },
} satisfies Record<string, OfficeSection>;

export const officeMenu: readonly OfficeSection[] = Object.values(officeSections);
