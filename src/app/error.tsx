"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/errorReporter";
import { Icon3D } from "@/components/shared/Icon3D";

/** Last safety net: a page-level crash shows this instead of a blank screen. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    reportClientError("page-error", error);
  }, [error]);

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <Icon3D name="warning" size={64} />
      <h1 className="text-lg font-bold text-ink">متأسفانه این صفحه با خطا روبه‌رو شد</h1>
      <p className="text-sm text-muted max-w-sm leading-relaxed">
        اطلاعات شما سالم است. دوباره تلاش کنید؛ اگر تکرار شد، خطا خودکار برای پشتیبانی ثبت شده است.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={reset}
          className="px-5 py-3 rounded-2xl bg-brand-fill text-white text-sm font-bold cursor-pointer"
        >
          تلاش دوباره
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-3 rounded-2xl border border-line text-sm font-bold cursor-pointer"
        >
          بارگذاری دوباره‌ی صفحه
        </button>
      </div>
    </main>
  );
}
