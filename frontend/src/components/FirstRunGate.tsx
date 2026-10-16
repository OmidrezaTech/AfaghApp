"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function FirstRunGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (pathname === "/setup") { setChecked(true); return; }
    fetch("/api/setup/status", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(s => { if (s?.setupRequired) router.replace("/setup"); else setChecked(true); })
      .catch(() => setChecked(true));
  }, [pathname, router]);
  if (pathname !== "/setup" && !checked) return <div className="min-h-screen bg-bg" aria-label="در حال بررسی راه‌اندازی" />;
  return null;
}
