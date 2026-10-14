"use client";

import Shell from "@/components/Shell";
import PermissionGuard from "@/components/PermissionGuard";

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell>
      <PermissionGuard>{children}</PermissionGuard>
    </Shell>
  );
}
