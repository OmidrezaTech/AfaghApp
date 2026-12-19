import type { Href } from "expo-router";
import { canOpen, type Person } from "@/auth/access";
import { officeSections } from "@/features/office/navigation";
import type { IconName } from "@/ui/native";

export type WorkspaceLink = { href: Href; label: string; icon: IconName; permission?: string; also?: string };
type MenuGroup = { label: string; icon: IconName; links: readonly WorkspaceLink[] };
export type MenuEntry = WorkspaceLink | MenuGroup;

const profile = { href: "/profile", label: "پروفایل من", icon: "person-outline" } as const;
const support = { href: "/office/support", label: "پشتیبانی کاربران", icon: "headset-outline", permission: "chats" } as const;
const dashboard = { href: "/office/admin", label: "داشبورد", icon: "grid-outline", permission: "dashboard" } as const;

const docks = {
  customer: [
    { href: "/customer", label: "داشبورد", icon: "grid-outline" },
    { href: "/customer/vault", label: "مدارک", icon: "archive-outline" },
    { href: "/customer/new", label: "درخواست", icon: "add-outline" },
    { href: "/customer/wallet", label: "کیف پول", icon: "wallet-outline" },
    profile,
  ],
  operator: [
    { href: "/operator", label: "داشبورد", icon: "grid-outline" },
    { href: "/operator/jobs", label: "گفتگوها", icon: "chatbubble-outline" },
    { href: "/operator/wallet", label: "کیف پول", icon: "wallet-outline" },
    { href: "/operator/complaints", label: "شکایات من", icon: "alert-circle-outline" },
    profile,
  ],
  institute_manager: [
    { href: "/institute", label: "داشبورد", icon: "grid-outline" },
    { href: "/operator", label: "دریافت کار", icon: "briefcase-outline" },
    { href: "/institute/team", label: "تیم من", icon: "people-outline" },
    { href: "/operator/jobs", label: "گفتگوها", icon: "chatbubble-outline" },
    profile,
  ],
} as const satisfies Record<string, readonly WorkspaceLink[]>;

const officeGroups: readonly MenuEntry[] = [
  dashboard,
  { ...officeSections.arbitration, label: "بازرسی و داوری", icon: "scale-outline" },
  { label: "مدیریت", icon: "people-outline", links: [
    { ...officeSections.users, icon: "person-outline" }, { ...officeSections.staff, icon: "id-card-outline" },
    { ...officeSections.institutes, icon: "business-outline" }, { ...officeSections.orders, icon: "cube-outline" },
  ] },
  { label: "مالی و خدمات", icon: "card-outline", links: [
    { ...officeSections.payments, icon: "wallet-outline" }, { ...officeSections.cards, icon: "card-outline" },
    { ...officeSections.catalog, icon: "pricetags-outline" },
  ] },
  { label: "محتوا و اطلاع‌رسانی", icon: "attach-outline", links: [
    { ...officeSections.blog, icon: "book-outline" },
    { ...officeSections.blog, href: "/office/admin/blog/new", label: "مطلب جدید", icon: "add-outline" },
    { ...officeSections.blog, href: "/office/admin/blog/categories", label: "دسته‌بندی‌ها", icon: "pricetags-outline" },
    { ...officeSections.announcements, icon: "megaphone-outline" },
  ] },
  { label: "ارتباط با کاربران", icon: "chatbubble-outline", links: [
    { ...officeSections.chats, icon: "chatbubbles-outline" }, support,
    { ...officeSections.complaints, icon: "alert-circle-outline" },
  ] },
  { ...officeSections.settings, label: "تنظیمات", icon: "settings-outline" },
];

export function workspaceDock(role: Person["role"]): readonly WorkspaceLink[] {
  return role === "admin" || role === "support" ? [] : docks[role];
}

export function workspaceMenu(user: Person, online: boolean): MenuEntry[] {
  if (user.role !== "admin" && user.role !== "support") return [];
  const canSee = ({ permission, also }: WorkspaceLink) => canOpen(user, online, ["admin", "support"], permission)
    && (!also || canOpen(user, online, ["admin", "support"], also));
  const menu: MenuEntry[] = [];
  for (const entry of officeGroups) {
    if ("links" in entry) {
      const links = entry.links.filter(canSee);
      if (links.length) menu.push({ ...entry, links });
    } else if (canSee(entry)) {
      menu.push(entry);
    }
  }
  return menu;
}

export function dockSelection(path: string, user: Person): Href | undefined {
  if (path === "/account" || path === "/customer/settings") return "/profile";
  if (path.startsWith("/customer/orders/") || path === "/customer/history") return "/customer";
  if (path.startsWith("/customer/wallet/")) return "/customer/wallet";
  if (path.startsWith("/operator/jobs/")) return "/operator/jobs";
  if (path.startsWith("/institute/orders/")) return "/institute";
  return workspaceDock(user.role).find((link) => link.href === path)?.href;
}

const leafRoutes: Record<string, { title: string; back?: Href }> = {
  "/customer": { title: "داشبورد" },
  "/customer/history": { title: "تاریخچهٔ درخواست‌ها", back: "/customer" },
  "/customer/new": { title: "درخواست جدید", back: "/customer" },
  "/customer/wallet": { title: "کیف پول" },
  "/customer/wallet/charge": { title: "شارژ کیف پول", back: "/customer/wallet" },
  "/customer/vault": { title: "بانک مدارک" },
  "/customer/complaints": { title: "پیگیری مشکلات", back: "/profile" },
  "/customer/settings": { title: "تنظیمات حساب", back: "/profile" },
  "/profile": { title: "پروفایل من" },
  "/account": { title: "حساب کاربری" },
  "/outbox": { title: "صف ارسال", back: "/account" },
  "/support-center": { title: "مرکز پشتیبانی", back: "/profile" },
  "/operator": { title: "داشبورد" },
  "/operator/jobs": { title: "گفتگوهای من" },
  "/operator/wallet": { title: "کیف پول" },
  "/operator/complaints": { title: "شکایات من" },
  "/institute": { title: "داشبورد" },
  "/institute/team": { title: "تیم من" },
  "/institute/complaints": { title: "شکایات مؤسسه", back: "/institute" },
  "/office/admin": { title: "داشبورد" },
  "/office/support": { title: "پشتیبانی کاربران" },
  "/office/admin/blog/new": { title: "مطلب جدید", back: "/office/admin/blog" },
  "/office/admin/blog/categories": { title: "دسته‌بندی‌های وبلاگ", back: "/office/admin/blog" },
};

const detailRoutes = [
  [/^\/customer\/orders\//, "جزئیات درخواست", "/customer"],
  [/^\/operator\/jobs\//, "جزئیات سفارش", "/operator/jobs"],
  [/^\/institute\/orders\//, "جزئیات سفارش", "/institute"],
  [/^\/office\/admin\/users\/\d+\/vault$/, "بانک مدارک کاربر", "/office/admin/users"],
  [/^\/office\/admin\/users\//, "جزئیات کاربر", "/office/admin/users"],
  [/^\/office\/admin\/blog\//, "ویرایش مطلب", "/office/admin/blog"],
  [/^\/office\/admin\/rate-card\//, "جزئیات نرخنامه", "/office/admin/rate-card"],
  [/^\/support-center\//, "گفتگوی پشتیبانی", "/support-center"],
  [/^\/office\/support\/\d+$/, "گفتگوی پشتیبانی", "/office/support"],
] as const;

export function workspaceHeader(path: string, role: Person["role"]): { title: string; back?: Href } {
  if (path === "/operator" && role === "institute_manager") return { title: "دریافت کار" };
  if (leafRoutes[path]) return leafRoutes[path];
  const detail = detailRoutes.find(([pattern]) => pattern.test(path));
  if (detail) return { title: detail[1], back: detail[2] };
  return { title: Object.values(officeSections).find((section) => section.href === path)?.label ?? "حساب کاربری" };
}
