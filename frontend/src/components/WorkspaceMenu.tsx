"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { isGroup, type Entry } from "@/lib/workspaceNavigation";

const DESCRIPTIONS: Record<string, string> = {
  "/app": "درخواست‌ها و گفتگوهای شما",
  "/app/vault": "مدارک و اطلاعات ذخیره‌شده",
  "/app/complaints": "پیگیری درخواست‌های نیازمند رسیدگی",
  "/app/wallet": "موجودی، پرداخت‌ها و تراکنش‌ها",
  "/operator": "درخواست‌های قابل پذیرش و حضور شما",
  "/operator/jobs": "پیام‌ها، فایل‌ها و کارهای در جریان",
  "/operator/wallet": "درآمد، موجودی و تسویه‌ها",
  "/operator/complaints": "پرونده‌ها و پیگیری نتیجه",
  "/support-center": "گفتگو با تیم پشتیبانی آفاق",
  "/institute": "نمای کلی فعالیت مؤسسه",
  "/institute/team": "اعضا، همکاری و حضور تیم",
  "/admin": "آمار و نمای کلی فعالیت‌ها",
  "/admin/users": "حساب‌ها و وضعیت کاربران",
  "/admin/orders": "درخواست‌ها و مراحل انجام کار",
  "/admin/payments": "پرداخت‌ها، شارژ و تسویه‌ها",
};

export default function WorkspaceMenu({
  entries,
  activeHref,
  variant = "profile",
}: {
  entries: Entry[];
  activeHref?: string;
  variant?: "profile" | "sidebar";
}) {
  const singles = entries.filter((entry) => !isGroup(entry));
  const groups =
    variant === "sidebar"
      ? entries.map((entry) =>
          isGroup(entry) ? entry : { label: "", children: [entry] },
        )
      : [
          ...(singles.length
            ? [{ label: "فضای کار شما", children: singles }]
            : []),
          ...entries.filter(isGroup),
        ];
  return (
    <nav
      className={`account-menu account-menu-${variant}`}
      aria-label={variant === "sidebar" ? "منوی اصلی" : "بخش‌های حساب"}
    >
      {groups.map((group) => (
        <section
          key={
            group.label ||
            (!isGroup(group.children[0])
              ? group.children[0]?.href
              : "navigation")
          }
          className="account-menu-group"
        >
          {group.label && <h3>{group.label}</h3>}
          <div>
            {group.children.map(
              (item) =>
                !isGroup(item) && (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="account-menu-link"
                    aria-current={activeHref === item.href ? "page" : undefined}
                  >
                    <span className="account-menu-icon">
                      <Icon name={item.icon} size={21} />
                    </span>
                    <span>
                      <strong>{item.label}</strong>
                      {variant === "profile" && DESCRIPTIONS[item.href] && (
                        <small>{DESCRIPTIONS[item.href]}</small>
                      )}
                    </span>
                    <Icon name="forward" size={16} />
                  </Link>
                ),
            )}
          </div>
        </section>
      ))}
    </nav>
  );
}
