"use client";

import ComplaintPanel from "@/components/ComplaintPanel";

// پوسته (Shell) در operator/layout.tsx رندر می‌شود؛ اینجا نباید دوباره بیاید
export default function OperatorComplaintsPage() {
  return <ComplaintPanel chatBase="/operator" />;
}