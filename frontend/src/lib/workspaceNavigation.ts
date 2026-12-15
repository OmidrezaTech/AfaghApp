import type { Role, User } from "@/lib/types";

export const ROLE_HOME: Record<Role, string> = {
  customer: "/app",
  operator: "/operator",
  institute_manager: "/institute",
  support: "/admin",
  admin: "/admin",
};

export const ROLE_FA: Record<Role, string> = {
  customer: "پنل مشتری",
  operator: "پنل اپراتور",
  institute_manager: "پنل مؤسسه",
  support: "پنل کارمندان",
  admin: "مدیریت آفاق",
};

export type Item = { href: string; label: string; icon: string; perm?: string };
export type Entry =
  Item | { label: string; icon: string; children: Item[]; perm?: string };

export const isGroup = (
  e: Entry,
): e is { label: string; icon: string; children: Item[]; perm?: string } =>
  "children" in e;

/** منوی پنل: گروه‌بندی شده تا زیرمنو جای تب را بگیرد و اسکرول‌بار کوتاه بماند */
const NAV: Record<Role, Entry[]> = {
  customer: [
    { href: "/app", label: "داشبورد", icon: "dashboard" },
    { href: "/app/vault", label: "بانک مدارک", icon: "archive" },
    { href: "/app/complaints", label: "پیگیری مشکلات", icon: "gavel" },
    { href: "/app/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  operator: [
    { href: "/operator", label: "داشبورد", icon: "dashboard" },
    { href: "/operator/jobs", label: "گفتگوهای من", icon: "chat" },
    { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
    { href: "/operator/complaints", label: "شکایات من", icon: "gavel" },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  institute_manager: [
    { href: "/institute", label: "داشبورد", icon: "dashboard" },
    { href: "/operator", label: "دریافت کار", icon: "online" },
    {
      label: "موسسه من",
      icon: "building",
      children: [
        { href: "/institute/team", label: "اعضا و تیم", icon: "users" },
        { href: "/operator/jobs", label: "گفتگوهای من", icon: "chat" },
        { href: "/operator/wallet", label: "کیف پول", icon: "wallet" },
        { href: "/institute/complaints", label: "شکایات", icon: "gavel" },
      ],
    },
    { href: "/support-center", label: "پشتیبانی", icon: "headset" },
  ],
  // کارمند دقیقاً همان ساختار منوی مالک را می‌بیند، ولی هر آیتم به دسترسی
  // خودش گره خورده — پس فقط بخش‌های مجازش نمایش داده می‌شود.
  support: [
    { href: "/admin", label: "داشبورد", icon: "dashboard", perm: "dashboard" },
    {
      label: "ارتباط با کاربران",
      icon: "chat",
      perm: "chats",
      children: [
        { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
        { href: "/support", label: "پشتیبانی کاربران", icon: "headset" },
      ],
    },
    {
      label: "مدیریت",
      icon: "users",
      perm: "people",
      children: [
        { href: "/admin/users", label: "کاربران", icon: "user", perm: "users" },
        {
          href: "/admin/staff",
          label: "کارمندان",
          icon: "badge",
          perm: "staff",
        },
        {
          href: "/admin/institutes",
          label: "موسسات",
          icon: "building",
          perm: "institutes",
        },
        {
          href: "/admin/orders",
          label: "سفارش‌ها",
          icon: "box",
          perm: "orders",
        },
      ],
    },
    {
      label: "مالی و خدمات",
      icon: "card",
      perm: "money",
      children: [
        {
          href: "/admin/payments",
          label: "مالی",
          icon: "wallet",
          perm: "finance",
        },
        {
          href: "/admin/deposit-cards",
          label: "کارت‌های واریز",
          icon: "card",
          perm: "deposit_cards",
        },
        {
          href: "/admin/rate-card",
          label: "نرخنامه",
          icon: "tag",
          perm: "services",
        },
      ],
    },
    {
      label: "رسیدگی به مشکلات",
      icon: "gavel",
      perm: "dispute",
      children: [
        {
          href: "/support/complaints",
          label: "شکایات",
          icon: "gavel",
          perm: "complaints",
        },
        {
          href: "/admin/arbitration",
          label: "بازرسی و داوری",
          icon: "gavel",
          perm: "arbitration",
        },
      ],
    },
    {
      label: "محتوا و اطلاع‌رسانی",
      icon: "clip",
      perm: "content",
      children: [
        { href: "/admin/blog", label: "مدیریت مطالب", icon: "clip" },
        { href: "/admin/blog/new", label: "مطلب جدید", icon: "plus" },
        { href: "/admin/blog/categories", label: "دسته‌بندی‌ها", icon: "tag" },
        { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: "bell" },
      ],
    },
    {
      href: "/admin/settings",
      label: "تنظیمات",
      icon: "gear",
      perm: "settings",
    },
  ],
  admin: [
    { href: "/admin", label: "داشبورد", icon: "dashboard", perm: "dashboard" },
    {
      href: "/admin/arbitration",
      label: "بازرسی و داوری",
      icon: "gavel",
      perm: "arbitration",
    },
    {
      label: "مدیریت",
      icon: "users",
      children: [
        { href: "/admin/users", label: "کاربران", icon: "user", perm: "users" },
        {
          href: "/admin/staff",
          label: "کارمندان",
          icon: "badge",
          perm: "staff",
        },
        {
          href: "/admin/institutes",
          label: "موسسات",
          icon: "building",
          perm: "institutes",
        },
        {
          href: "/admin/orders",
          label: "سفارش‌ها",
          icon: "box",
          perm: "orders",
        },
      ],
    },
    {
      label: "مالی و خدمات",
      icon: "card",
      children: [
        {
          href: "/admin/payments",
          label: "مالی",
          icon: "wallet",
          perm: "finance",
        },
        {
          href: "/admin/deposit-cards",
          label: "کارت‌های واریز",
          icon: "card",
          perm: "deposit_cards",
        },
        {
          href: "/admin/rate-card",
          label: "نرخنامه",
          icon: "tag",
          perm: "services",
        },
      ],
    },
    {
      label: "محتوا و اطلاع‌رسانی",
      icon: "clip",
      perm: "content",
      children: [
        { href: "/admin/blog", label: "مدیریت مطالب", icon: "clip" },
        { href: "/admin/landing", label: "ویرایش لندینگ", icon: "pencil" },
        { href: "/admin/blog/new", label: "مطلب جدید", icon: "plus" },
        { href: "/admin/blog/categories", label: "دسته‌بندی‌ها", icon: "tag" },
        { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: "bell" },
      ],
    },
    {
      label: "ارتباط با کاربران",
      icon: "chat",
      perm: "chats",
      children: [
        { href: "/admin/chats", label: "گفتگوها", icon: "chat" },
        { href: "/support", label: "پشتیبانی کاربران", icon: "headset" },
      ],
    },
    {
      href: "/admin/settings",
      label: "تنظیمات",
      icon: "gear",
      perm: "settings",
    },
  ],
};

/**
 * گروه‌هایی که «دسترسیِ» خودشان یک کلید مشخص نیست و از روی دسترسی
 * زیرمجموعه‌هایشان تصمیم می‌گیرند (حداقل یکی کافی است).
 */
const GROUP_ANY_OF: Record<string, string[]> = {
  people: ["users", "staff", "institutes", "orders"],
  money: ["finance", "deposit_cards", "services"],
  dispute: ["complaints", "arbitration"],
};

/**
 * زیرمجموعه‌های مجاز یک گروه.
 * آیتمی که دسترسی خودش را ندارد، دسترسی گروه را به ارث می‌برد؛
 * اگر گروه هم دسترسی نداشته باشد، آن آیتم برای کارمند همیشه باز است.
 */
function allowedKids(
  group: { perm?: string; children: Item[] },
  perms: Record<string, boolean>,
): Item[] {
  return group.children.filter((c) => {
    const need = c.perm ?? group.perm;
    return !need || !!perms[need];
  });
}

/** آیا کاربر این آیتم منو را می‌بیند؟ */
function visible(
  entry: Entry | undefined,
  perms: Record<string, boolean>,
): boolean {
  if (!entry) return false;
  if (!isGroup(entry)) return !entry.perm || !!perms[entry.perm];

  // گروه‌های any-of: با داشتن حداقل یکی از دسترسی‌ها باز می‌شوند
  const anyOf = entry.perm ? GROUP_ANY_OF[entry.perm] : undefined;
  if (anyOf && !anyOf.some((k) => perms[k])) return false;

  const kids = allowedKids(entry, perms);
  // گروهی که دسترسیِ صریح دارد و هیچ زیرمجموعه‌ای از آن باقی نمانده، پنهان است
  if (entry.perm && !kids.length) return false;
  return kids.length > 0;
}

export function workspaceNavigation(user: User | null): Entry[] {
  if (!user) return [];
  const all = NAV[user.role] ?? [];
  if (user.status === "pending" && user.role === "operator")
    return all.filter(
      (entry) =>
        !isGroup(entry) &&
        ["/operator", "/support-center"].includes(entry.href),
    );
  if (user.role !== "support") return all;
  const perms = user.permissions ?? {};
  return all
    .filter((entry) => visible(entry, perms))
    .map((entry) =>
      isGroup(entry)
        ? { ...entry, children: allowedKids(entry, perms) }
        : entry,
    );
}

export function flattenNavigation(entries: Entry[]): Item[] {
  return entries.flatMap((entry) =>
    isGroup(entry) ? entry.children : [entry],
  );
}
