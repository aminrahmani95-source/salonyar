"use client";

import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "info" | "error";

export interface ToastItem {
  id: number;
  message: string;
  tone?: ToastTone;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    // errors stay longer so there is time to read them
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === "error" ? 8000 : 4000);
  }, []);

  return { toasts, pushToast, dismissToast };
}

export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <section
      aria-label="اعلان‌های سیستم"
      aria-live="polite"
      className="fixed bottom-24 lg:bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none no-print"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={`pointer-events-auto flex items-start justify-between gap-2.5 px-4 py-3 rounded-xl border text-sm font-semibold leading-relaxed shadow-lg ${
            t.tone === "error"
              ? "bg-rose-700 text-white border-rose-800"
              : "bg-[#1E1216] text-white border-[#3A2A30]"
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {t.tone === "error" ? (
              <AlertCircle className="w-4 h-4 mt-0.5 text-white shrink-0" />
            ) : t.tone === "info" ? (
              <Info className="w-4 h-4 mt-0.5 text-[#E7C9A5] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
            )}
            <span className="break-words">{t.message}</span>
          </div>
          <button
            type="button"
            aria-label="بستن اعلان"
            onClick={() => onDismiss(t.id)}
            className="text-white/70 hover:text-white cursor-pointer shrink-0 transition p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </section>
  );
}
