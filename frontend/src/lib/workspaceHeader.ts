/** Stable parent destinations also work when a detail page is opened directly. */
export function workspaceHeaderRoute(path: string, title: string) {
  const routes = [
    [/^\/app\/new$/, "درخواست جدید", "/app", "بازگشت به داشبورد"],
    [
      /^\/app\/wallet\/charge$/,
      "شارژ کیف پول",
      "/app/wallet",
      "بازگشت به کیف پول",
    ],
    [/^\/app\/history$/, "تاریخچهٔ درخواست‌ها", "/app", "بازگشت به داشبورد"],
    [
      /^\/admin\/blog\/categories$/,
      "دسته‌بندی‌های وبلاگ",
      "/admin/blog",
      "بازگشت به مدیریت مطالب",
    ],
    [
      /^\/admin\/blog\/new$/,
      "مطلب جدید",
      "/admin/blog",
      "بازگشت به فهرست مطالب",
    ],
    [
      /^\/admin\/blog\/\d+$/,
      "ویرایش مطلب",
      "/admin/blog",
      "بازگشت به فهرست مطالب",
    ],
    [
      /^\/admin\/users\/\d+\/vault$/,
      "بانک مدارک کاربر",
      "/admin/users",
      "بازگشت به کاربران",
    ],
    [
      /^\/admin\/users\/\d+$/,
      "جزئیات کاربر",
      "/admin/users",
      "بازگشت به لیست کاربران",
    ],
    [
      /^\/admin\/rate-card\/\d+$/,
      "جزئیات نرخنامه",
      "/admin/rate-card",
      "بازگشت به نرخنامه خدمات",
    ],
  ] as const;
  const match = routes.find(([pattern]) => pattern.test(path));
  return match
    ? { title: match[1], backHref: match[2], backLabel: match[3] }
    : { title, backHref: undefined, backLabel: undefined };
}
