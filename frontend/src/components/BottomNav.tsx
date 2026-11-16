"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import Icon from "@/components/Icon";

export type DockItem = {
  href: string;
  label: string;
  icon: string;
  active?: boolean;
};

/** Primary app destinations, with a shared appearance and moving active indicator. */
export default function BottomNav({
  items,
  label = "دسترسی سریع",
  moreLabel = "باز کردن همه بخش‌ها",
  moreOpen = false,
  onMore,
}: {
  items: DockItem[];
  label?: string;
  moreLabel?: string;
  moreOpen?: boolean;
  onMore?: () => void;
}) {
  const pathname = usePathname();
  const root = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const measure = useCallback((animate = false) => {
    const nav = root.current;
    const pill = indicator.current;
    if (!nav || !pill) return;
    const selected = nav.querySelector<HTMLElement>(
      '[data-active="true"], [aria-current="page"]',
    );
    if (!selected) {
      pill.style.opacity = "0";
      return;
    }
    const from = getComputedStyle(pill).transform;
    const target = `translateX(${selected.offsetLeft}px)`;
    pill.getAnimations().forEach((animation) => animation.cancel());
    pill.style.width = `${selected.offsetWidth}px`;
    pill.style.transform = target;
    pill.style.opacity = "1";
    if (
      animate &&
      placed.current &&
      from !== "none" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      pill.animate([{ transform: from }, { transform: target }], {
        duration: 280,
        easing: "cubic-bezier(.22,1,.36,1)",
      });
    }
    placed.current = true;
  }, []);
  const matched = items.find(
    (item) =>
      item.active ??
      (pathname === item.href ||
        (item.href !== "/" && pathname.startsWith(`${item.href}/`))),
  )?.href;
  const activeKey = onMore && (moreOpen || !matched) ? "more" : matched;
  useLayoutEffect(() => {
    measure(true);
  }, [activeKey, measure]);
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <nav ref={root} className="bottom-dock" aria-label={label}>
      <span
        ref={indicator}
        className="bottom-dock-indicator"
        aria-hidden="true"
      />
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="bottom-dock-link"
          aria-current={
            !moreOpen && activeKey === item.href ? "page" : undefined
          }
        >
          <span className="bottom-dock-icon">
            <Icon name={item.icon} size={22} />
          </span>
          <span>{item.label}</span>
        </Link>
      ))}
      {onMore && (
        <button
          type="button"
          className="bottom-dock-link"
          aria-label={moreLabel}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-pressed={moreOpen}
          data-active={activeKey === "more" || undefined}
          onClick={onMore}
        >
          <span className="bottom-dock-icon">
            <Icon name="menu" size={22} />
          </span>
          <span>بیشتر</span>
        </button>
      )}
    </nav>
  );
}
