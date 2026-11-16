"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { isGroup, type Entry, type Item } from "@/lib/workspaceNavigation";
import { normalizeSearch } from "@/lib/servicePresentation";
import type { User } from "@/lib/types";

export default function WorkspaceSidebar({
  user,
  entries,
  activeHref,
  home,
  roleLabel,
  onNavigate,
  onLogout,
}: {
  user: User;
  entries: Entry[];
  activeHref?: string;
  home: string;
  roleLabel: string;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const id = useId().replace(/:/g, "");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const staff = user.role === "admin" || user.role === "support";
  const activeGroup = entries.find(
    (entry) =>
      isGroup(entry) && entry.children.some((item) => item.href === activeHref),
  );
  const activeGroupName =
    activeGroup && isGroup(activeGroup) ? activeGroup.label : "";
  useEffect(() => {
    if (activeGroupName)
      setExpanded((previous) =>
        previous[activeGroupName]
          ? previous
          : { ...previous, [activeGroupName]: true },
      );
  }, [activeHref, activeGroupName]);
  const visible = useMemo(() => {
    const term = normalizeSearch(query);
    if (!term) return entries;
    return entries.flatMap<Entry>((entry) => {
      if (!isGroup(entry))
        return normalizeSearch(entry.label).includes(term) ? [entry] : [];
      const children = normalizeSearch(entry.label).includes(term)
        ? entry.children
        : entry.children.filter((item) =>
            normalizeSearch(item.label).includes(term),
          );
      return children.length ? [{ ...entry, children }] : [];
    });
  }, [entries, query]);
  const itemLink = (item: Item) => (
    <Link
      key={item.href}
      href={item.href}
      className="workspace-nav-link"
      aria-current={item.href === activeHref ? "page" : undefined}
      onClick={onNavigate}
    >
      <Icon name={item.icon} size={20} />
      <span>{item.label}</span>
      {item.href === activeHref && <i aria-hidden="true" />}
    </Link>
  );
  return (
    <div className="workspace-sidebar-content">
      <Link
        href={home}
        className="workspace-sidebar-brand"
        onClick={onNavigate}
      >
        <Image src="/afagh-logo.png" alt="" width={40} height={40} />
        <span>
          <strong>آفاق‌اپ</strong>
          <small>{roleLabel}</small>
        </span>
      </Link>
      {user.role === "customer" && (
        <Link
          href="/app/new"
          className="workspace-sidebar-create"
          onClick={onNavigate}
          aria-current={activeHref === "/app/new" ? "page" : undefined}
        >
          <Icon name="plus" size={19} /> درخواست جدید{" "}
          <Icon name="arrow" size={16} />
        </Link>
      )}
      {staff && (
        <label className="workspace-nav-search">
          <Icon name="search" size={17} />
          <input
            type="search"
            aria-label="جستجو در منو"
            placeholder="جستجوی بخش‌ها…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      <nav className="workspace-sidebar-nav nav-scroll" aria-label="منوی اصلی">
        {visible.map((entry, index) => {
          if (!isGroup(entry)) return itemLink(entry);
          const open = !!query.trim() || !!expanded[entry.label];
          const selected = entry.children.some(
            (item) => item.href === activeHref,
          );
          return (
            <section className="workspace-nav-group" key={entry.label}>
              <button
                type="button"
                className="workspace-nav-group-toggle"
                data-selected={selected || undefined}
                aria-expanded={open}
                aria-controls={`${id}-group-${index}`}
                onClick={() =>
                  setExpanded((previous) => ({
                    ...previous,
                    [entry.label]: !open,
                  }))
                }
              >
                <Icon name={entry.icon} size={19} />
                <span>{entry.label}</span>
                <Icon name="down" size={15} />
              </button>
              {open && (
                <div
                  id={`${id}-group-${index}`}
                  className="workspace-nav-children"
                >
                  {entry.children.map(itemLink)}
                </div>
              )}
            </section>
          );
        })}
        {!visible.length && (
          <p className="workspace-nav-empty">بخشی پیدا نشد.</p>
        )}
      </nav>
      <footer className="workspace-sidebar-footer">
        <Link
          href="/profile"
          aria-label="پروفایل من"
          className="workspace-sidebar-account"
          onClick={onNavigate}
          aria-current={activeHref === "/profile" ? "page" : undefined}
        >
          <span className="workspace-sidebar-avatar">
            {user.fullName?.trim().charAt(0) || "آ"}
          </span>
          <span>
            <strong>{user.fullName || "حساب من"}</strong>
            <small>پروفایل و تنظیمات حساب</small>
          </span>
          <Icon name="forward" size={16} />
        </Link>
        <div className="workspace-sidebar-footer-actions">
          <Link href="/" onClick={onNavigate}>
            <Icon name="home" size={16} /> وب‌سایت
          </Link>
          <button type="button" onClick={onLogout}>
            <Icon name="logout" size={16} /> خروج از حساب
          </button>
        </div>
      </footer>
    </div>
  );
}
