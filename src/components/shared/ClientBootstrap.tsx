"use client";

import { useEffect } from "react";
import { installGlobalErrorReporting } from "@/lib/errorReporter";
import { BASE_PATH } from "@/lib/backend/config";
import { applyTheme, currentTheme } from "@/lib/theme";

/** One-time browser setup: error reporting, theme colour, and the offline app shell (service worker). */
export function ClientBootstrap() {
  useEffect(() => {
    // نشانه برای «خوددرمانی»: کدهای صفحه سالم رسیده و اجرا شده‌اند
    document.documentElement.dataset.ready = "1";
    installGlobalErrorReporting();
    applyTheme(currentTheme()); // رنگ نوار بالای گوشی را با تم هماهنگ کن
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` }).catch(() => {
        /* the site works without it */
      });
    }
  }, []);
  return null;
}
