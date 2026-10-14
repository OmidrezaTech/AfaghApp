"use client";

import Shell from "@/components/Shell";
import PermissionGuard from "@/components/PermissionGuard";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  // کارمند همان پنل را می‌بیند، ولی فقط بخش‌هایی که دسترسی دارد
  return (
    <Shell>
      <PermissionGuard>{children}</PermissionGuard>
    </Shell>
  );
}