"use client";

import { useEffect } from "react";

/**
 * Registers the PWA service worker — production builds only, best-effort.
 * Renders nothing; failures are silently ignored so the app keeps working
 * in browsers without service worker support.
 */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    try {
      if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        /* registration is best-effort — never break the app for the SW */
      });
    } catch {
      /* feature-safe: ignore */
    }
  }, []);

  return null;
}
