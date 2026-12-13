/**
 * Turns any technical error (network, Supabase, Postgres) into one clear
 * Persian sentence a salon owner can act on.
 */

export const NETWORK_ERROR_MESSAGE =
  "ارتباط با سرور برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.";

const PERSIAN = /[؀-ۿ]/;

interface ErrorLike {
  message?: unknown;
  code?: unknown;
  name?: unknown;
  status?: unknown;
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const e = (err ?? {}) as ErrorLike;
  const msg = String(e.message ?? "");
  const name = String(e.name ?? "");
  return (
    name === "AuthRetryableFetchError" ||
    name === "TypeError" && /fetch|network|load failed/i.test(msg) ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|aborted/i.test(msg) ||
    e.status === 0
  );
}

export function toPersianError(err: unknown, fallback = "خطای غیرمنتظره رخ داد. دوباره تلاش کنید."): Error {
  if (isNetworkError(err)) return new Error(NETWORK_ERROR_MESSAGE);
  const e = (err ?? {}) as ErrorLike;
  const code = String(e.code ?? "");
  const msg = String(e.message ?? "");

  if (code === "23P01") {
    return new Error("این ساعت همین الان رزرو شد؛ لطفاً ساعت دیگری انتخاب کنید.");
  }
  if (code === "PGRST202" || code === "PGRST205" || code === "42883" || code === "42P01") {
    return new Error("سرور هنوز کامل راه‌اندازی نشده است. مدیر کل باید فایل‌های SQL را اجرا کند.");
  }
  if (/jwt expired|invalid jwt|refresh token/i.test(msg)) {
    return new Error("زمان ورود شما تمام شده است. لطفاً دوباره وارد شوید.");
  }
  if (PERSIAN.test(msg)) {
    return new Error(msg.replace(/^.*?ERROR:\s*/, ""));
  }
  if (code === "42501" || /permission denied|row-level security|not authorized/i.test(msg)) {
    return new Error("شما به این بخش دسترسی ندارید. اگر فکر می‌کنید اشتباه است، دوباره وارد شوید.");
  }
  if (code === "23505") {
    return new Error("این مورد قبلاً ثبت شده است.");
  }
  if (/payload too large|exceeded the maximum allowed size|entity too large/i.test(msg)) {
    return new Error("حجم عکس بیشتر از حد مجاز (۲ مگابایت) است.");
  }
  if (/mime type|invalid_mime/i.test(msg)) {
    return new Error("فقط عکس JPG، PNG یا WEBP قابل آپلود است.");
  }
  return new Error(fallback);
}

/** Message of anything thrown, ready to show in a toast or form. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error && PERSIAN.test(err.message)) return err.message;
  return toPersianError(err).message;
}
