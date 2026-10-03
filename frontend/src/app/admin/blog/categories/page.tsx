import type { Metadata } from "next";
import CategoryManagerPage from "../CategoryManager";

export const metadata: Metadata = { title: "دسته‌بندی‌های وبلاگ | پنل مدیریت" };

/** صفحه مستقل مدیریت دسته‌بندی‌های وبلاگ */
export default function BlogCategoriesPage() {
  return <CategoryManagerPage />;
}
