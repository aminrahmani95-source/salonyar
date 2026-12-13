"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyTheme, chooseTheme, currentTheme, readStoredTheme, type ThemeChoice } from "@/lib/theme";

/**
 * دکمه‌ی کوچک تغییر تم (روشن ⇄ تیره).
 * tone="onDark" برای سربرگ‌های تیره (مثل کنسول مدیر کل).
 */
export function ThemeToggle({ tone = "plain" }: { tone?: "plain" | "onDark" | "bare" }) {
  const [theme, setTheme] = useState<ThemeChoice | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- read the theme the boot script already applied
    setTheme(currentTheme());

    // تا وقتی کاربر خودش انتخاب نکرده، با تغییر تنظیم گوشی همراه شو
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const onChange = () => {
      if (readStoredTheme()) return;
      const next: ThemeChoice = mq.matches ? "dark" : "light";
      applyTheme(next);
      setTheme(next);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isDark = theme === "dark";
  const label = isDark ? "رفتن به حالت روشن" : "رفتن به حالت تیره";

  const toggle = () => {
    const next: ThemeChoice = currentTheme() === "dark" ? "light" : "dark";
    chooseTheme(next);
    setTheme(next);
  };

  const cls =
    tone === "onDark"
      ? "bg-white/10 hover:bg-white/20 border border-white/15 text-white"
      : tone === "bare"
        ? "rounded-lg hover:bg-mist text-ink-2"
        : "border border-line bg-surface hover:bg-mist text-ink-2";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`no-print shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${cls}`}
    >
      {/* قبل از خواندن تم، آیکون خنثی نشان بده تا با سرور فرق نکند */}
      {theme === null ? (
        <Moon className="w-4 h-4 opacity-0" aria-hidden />
      ) : isDark ? (
        <Sun className="w-4 h-4" aria-hidden />
      ) : (
        <Moon className="w-4 h-4" aria-hidden />
      )}
    </button>
  );
}
