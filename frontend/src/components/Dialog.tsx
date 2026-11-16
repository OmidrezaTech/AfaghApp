"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

export default function Dialog({
  open,
  onClose,
  title,
  children,
  className = "max-w-lg",
  drawer = false,
  side = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  className?: string;
  drawer?: boolean;
  side?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const titleId = useId();
  const [present, setPresent] = useState(open);

  useEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    const timer = window.setTimeout(() => setPresent(false), 170);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !panel.current) return;
    const el = panel.current;
    const previous = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const siblings = Array.from(document.body.children).filter(
      (child) => !child.contains(el) && child instanceof HTMLElement,
    ) as HTMLElement[];
    const inert = siblings.map((child) => child.inert);
    siblings.forEach((child) => {
      child.inert = true;
    });
    const focusable = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
        ),
      ).filter((node) => node.getClientRects().length > 0);
    (focusable()[0] ?? el).focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) {
        event.preventDefault();
        el.focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === el)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    el.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("keydown", key);
      document.body.style.overflow = scroll;
      siblings.forEach((child, index) => {
        child.inert = inert[index];
      });
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if ((!open && !present) || typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`dialog-backdrop ${side ? "is-side" : drawer ? "is-sheet" : ""}`}
      data-state={open ? "open" : "closing"}
      aria-hidden={!open || undefined}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`dialog-panel ${side ? "is-side" : drawer ? "is-sheet" : ""} ${className}`}
      >
        <header className="dialog-header">
          <h2 id={titleId} className="text-sm font-semibold">
            {title}
          </h2>
          <button
            type="button"
            className="btn-quiet btn-icon"
            onClick={onClose}
            aria-label="بستن"
          >
            <Icon name="x" size={18} />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
