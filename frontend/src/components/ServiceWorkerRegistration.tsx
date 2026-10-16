"use client";

import { useEffect } from "react";

type DeferredInstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    afaghInstallPrompt?: DeferredInstallPrompt;
  }
}

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      window.afaghInstallPrompt = event as DeferredInstallPrompt;
      window.dispatchEvent(new Event("afagh:install-prompt"));
    };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    return () => window.removeEventListener("beforeinstallprompt", onInstallPrompt);
  }, []);

  return null;
}
