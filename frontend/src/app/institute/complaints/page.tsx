"use client";

import ComplaintPanel from "@/components/ComplaintPanel";

// پوسته (Shell) در institute/layout.tsx رندر می‌شود؛ اینجا نباید دوباره بیاید
export default function InstituteComplaintsPage() {
  return <ComplaintPanel chatBase="/operator" />;
}