"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** زیرعنوان کوچک (اختیاری) */
  subtitle?: ReactNode;
  children: ReactNode;
  /** دکمه‌های پایین برگه (همیشه دیده می‌شوند) */
  footer?: ReactNode;
  /** عرض روی کامپیوتر */
  size?: "md" | "lg";
}

/**
 * برگه: روی گوشی از پایین بالا می‌آید، روی کامپیوتر وسط صفحه باز می‌شود.
 * از <dialog> خود مرورگر استفاده می‌کند (Esc، تمرکز و صفحه‌خوان درست کار می‌کنند).
 */
export function Sheet({ open, onClose, title, subtitle, children, footer, size = "md" }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const handleClose = () => onCloseRef.current();
    // بستن با لمس بیرون برگه
    let downOutside = false;
    const outside = (e: PointerEvent) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => (downOutside = outside(e));
    const onUp = (e: PointerEvent) => {
      if (downOutside && outside(e)) d.close();
    };
    d.addEventListener("close", handleClose);
    d.addEventListener("pointerdown", onDown);
    d.addEventListener("pointerup", onUp);
    return () => {
      d.removeEventListener("close", handleClose);
      d.removeEventListener("pointerdown", onDown);
      d.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`sheet text-right text-ink bg-surface border border-line shadow-2xl p-0
        w-full max-w-none mb-0 mt-auto mx-0 rounded-t-2xl max-h-[92dvh]
        sm:m-auto sm:rounded-2xl sm:max-h-[85dvh] ${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"} sm:w-[calc(100%-2rem)]`}
    >
      {open && (
        <div className="flex flex-col max-h-[92dvh] sm:max-h-[85dvh]">
          <div className="sm:hidden w-10 h-1 rounded-full bg-line mx-auto mt-2.5" aria-hidden />
          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-line">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-bold text-ink truncate">
                {title}
              </h2>
              {subtitle && <div className="text-xs text-muted mt-0.5">{subtitle}</div>}
            </div>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label="بستن"
              className="w-9 h-9 -mt-1 -ml-2 rounded-lg flex items-center justify-center text-muted hover:bg-mist cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
          {footer && (
            <div className="px-5 py-3 border-t border-line bg-surface pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
