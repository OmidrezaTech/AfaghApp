"use client";

import ComplaintPanel from "@/components/ComplaintPanel";

// پوسته (Shell) در app/layout.tsx رندر می‌شود؛ اینجا نباید دوباره بیاید
export default function CustomerComplaintsPage() {
  return <ComplaintPanel chatBase="/app" />;
}