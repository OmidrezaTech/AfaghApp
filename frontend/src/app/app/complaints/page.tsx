"use client";

import Shell from "@/components/Shell";
import ComplaintPanel from "@/components/ComplaintPanel";

export default function CustomerComplaintsPage() {
  return (
    <Shell>
      <ComplaintPanel chatBase="/app" />
    </Shell>
  );
}