"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const REVEALS =
  ".discovery-card, .journey-grid > li, .home-benefits > div, .home-final-cta, .home-section-heading, .customer-next-card, .customer-quick-links > a, .customer-stats > *, .request-category, .home-document-grid > div";

/** Progressive motion: content and navigation still work without animation. */
export default function MotionExperience() {
  const pathname = usePathname();
  const previousPath = useRef(pathname);

  useEffect(() => {
    const viewport = window.visualViewport;
    const sync = () => {
      const height = viewport?.height || innerHeight;
      const keyboardOffset = Math.max(
        0,
        innerHeight - height - (viewport?.offsetTop || 0),
      );
      document.documentElement.style.setProperty(
        "--afagh-visible-height",
        `${height}px`,
      );
      document.documentElement.style.setProperty(
        "--afagh-keyboard-offset",
        `${keyboardOffset}px`,
      );
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    if (pathname === "/") {
      previousPath.current = pathname;
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const seen = new WeakSet<Element>();
    const pending = new Set<HTMLElement>();
    const animations = new Set<Animation>();
    const animate = (element: HTMLElement, delay = 0) => {
      element.classList.remove("motion-await");
      pending.delete(element);
      if (reduced.matches) return;
      const animation = element.animate(
        [
          { opacity: 0, transform: "translateY(16px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: 420,
          delay,
          easing: "cubic-bezier(.22,1,.36,1)",
          fill: "backwards",
        },
      );
      animations.add(animation);
      animation.finished
        .catch(() => {})
        .finally(() => animations.delete(animation));
    };
    const observer = new IntersectionObserver(
      (entries) => {
        let index = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animate(entry.target as HTMLElement, Math.min(index++ * 45, 135));
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
    const scan = () => {
      document.querySelectorAll<HTMLElement>(REVEALS).forEach((element) => {
        if (seen.has(element)) return;
        seen.add(element);
        if (reduced.matches) return;
        if (element.getBoundingClientRect().top >= innerHeight) {
          element.classList.add("motion-await");
          pending.add(element);
        }
        observer.observe(element);
      });
    };
    let frame = 0;
    const mutations = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scan);
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    scan();
    if (previousPath.current !== pathname && !reduced.matches) {
      document
        .querySelector("#main-content, main")
        ?.animate([{ opacity: 0.55 }, { opacity: 1 }], {
          duration: 140,
          easing: "ease-out",
        });
    }
    previousPath.current = pathname;
    const stop = () => {
      if (reduced.matches) {
        animations.forEach((animation) => animation.cancel());
        pending.forEach((element) => element.classList.remove("motion-await"));
        pending.clear();
      }
    };
    reduced.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
      pending.forEach((element) => element.classList.remove("motion-await"));
      reduced.removeEventListener("change", stop);
    };
  }, [pathname]);

  return null;
}
