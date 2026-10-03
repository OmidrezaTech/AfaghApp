"use client";

import Shell from "@/components/Shell";
import ComplaintPanel from "@/components/ComplaintPanel";

export default function InstituteComplaintsPage() {
  return (
    <Shell>
      <ComplaintPanel chatBase="/operator" />
    </Shell>
  );
}