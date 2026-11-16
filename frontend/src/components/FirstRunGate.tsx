"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function FirstRunGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (pathname === "/setup") {
      setChecked(true);
      return;
    }
    fetch("/api/setup/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s?.setupRequired) router.replace("/setup");
        else setChecked(true);
      })
      .catch(() => setChecked(true));
  }, [pathname, router]);
  if (pathname !== "/setup" && !checked)
    return (
      <div
        className="fixed inset-0 z-[100] grid place-items-center bg-bg"
        role="status"
        aria-label="در حال آماده‌سازی آفاق"
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent"
          aria-hidden="true"
        />
      </div>
    );
  return null;
}
