"use client";

import { useEffect } from "react";
import { installGlobalErrorReporting } from "@/lib/errorReporter";
import { BASE_PATH } from "@/lib/backend/config";

/** One-time browser setup: error reporting and the offline app shell (service worker). */
export function ClientBootstrap() {
  useEffect(() => {
    installGlobalErrorReporting();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` }).catch(() => {
        /* the site works without it */
      });
    }
  }, []);
  return null;
}
