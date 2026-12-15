"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function FirstRunGate() {
  const pathname = usePathname();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const setupComplete = useRef(false);
  const publicPage =
    pathname === "/" ||
    ["/about", "/contact", "/announcements", "/faq"].includes(pathname) ||
    ["/services", "/blog"].some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
  useEffect(() => {
    if (pathname === "/setup") {
      setupComplete.current = false;
      setChecked(true);
      return;
    }
    if (setupComplete.current) return;
    const controller = new AbortController();
    fetch("/api/setup/status", { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (controller.signal.aborted) return;
        if (s?.setupRequired) router.replace("/setup");
        else {
          setupComplete.current = s?.setupRequired === false;
          setChecked(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setChecked(true);
      });
    return () => controller.abort();
  }, [pathname, router]);
  // Public server-rendered content can paint while the setup check runs.
  // Account/installation routes still wait, and an unfinished setup still redirects.
  if (pathname !== "/setup" && !checked && !publicPage)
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
