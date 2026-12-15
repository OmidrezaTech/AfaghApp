"use client";

import { useEffect } from "react";

export default function LandingMotion() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = true;
    let loading = false;
    let stop: (() => void) | undefined;

    async function sync() {
      if (preference.matches) {
        stop?.();
        stop = undefined;
        return;
      }
      if (loading || stop || document.readyState !== "complete") return;
      const main = document.querySelector<HTMLElement>(".landing-home");
      if (!main) return;
      loading = true;
      try {
        const { enableScrollReveals } = await import("./landingMotionRuntime");
        if (active && !preference.matches) stop = enableScrollReveals(main);
      } catch {
        // All sections remain visible without scroll animations.
      } finally {
        loading = false;
      }
    }

    void sync();
    window.addEventListener("load", sync, { once: true });
    preference.addEventListener("change", sync);
    return () => {
      active = false;
      stop?.();
      window.removeEventListener("load", sync);
      preference.removeEventListener("change", sync);
    };
  }, []);

  return null;
}
