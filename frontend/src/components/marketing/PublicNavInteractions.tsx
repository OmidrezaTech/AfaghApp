"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Icon from "@/components/Icon";

const menu = [
  { href: "/", label: "خانه", icon: "home" },
  { href: "/services", label: "خدمات و تعرفه‌ها", icon: "briefcase" },
  { href: "/blog", label: "آموزش و وبلاگ", icon: "doc" },
  { href: "/announcements", label: "اطلاعیه‌ها", icon: "bell" },
  { href: "/about", label: "درباره آفاق", icon: "info" },
  { href: "/contact", label: "تماس با ما", icon: "headset" },
];

/** Direct navigation, like the earlier public menu; no grid or nested disclosures. */
export function PublicNavLinks({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  return menu.map(({ href, label, icon }) => (
    <Link key={href} href={href} aria-current={pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ? "page" : undefined}>
      {compact && <Icon name={icon} size={20} />}
      <span>{label}</span>
    </Link>
  ));
}


/** Native disclosure menus remain usable without JS; enhance focus and dismissal. */
export default function PublicNavInteractions() {
  const marker = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const header = marker.current?.closest("header");
    if (!header) return;
    const close = () => header.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((details) => { details.open = false; });
    close();
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!header.contains(target) || target.closest("a[href]")) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !header.contains(document.activeElement)) return;
      const opened = Array.from(header.querySelectorAll<HTMLDetailsElement>("details[open]"));
      const focused = opened.reverse().find((details) => details.contains(document.activeElement));
      if (!focused) return;
      focused.open = false;
      focused.querySelector<HTMLElement>(":scope > summary")?.focus();
      event.preventDefault();
    };
    document.addEventListener("click", onClick);
    header.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      header.removeEventListener("keydown", onKey);
    };
  }, [pathname]);
  return <span hidden ref={marker} />;
}
