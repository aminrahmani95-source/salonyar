"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/errorReporter";

/** Last safety net: a page-level crash shows this instead of a blank screen. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    reportClientError("page-error", error);
  }, [error]);

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-[#FCF8F7] px-6 text-center">
      <h1 className="text-lg font-black text-[#26131B]">متأسفانه این صفحه با خطا روبه‌رو شد</h1>
      <p className="text-sm text-[#6E5A62] max-w-sm leading-relaxed">
        اطلاعات شما سالم است. دوباره تلاش کنید؛ اگر تکرار شد، خطا خودکار برای پشتیبانی ثبت شده است.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={reset}
          className="px-5 py-3 rounded-2xl bg-[#8B324F] text-white text-sm font-bold cursor-pointer"
        >
          تلاش دوباره
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-3 rounded-2xl border border-[#EDE2DF] text-sm font-bold cursor-pointer"
        >
          بارگذاری دوباره‌ی صفحه
        </button>
      </div>
    </div>
  );
}
