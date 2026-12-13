/**
 * The server schema version this app build needs. Every new SQL migration
 * raises public.salonyar_schema_version() and gets listed here, so the super
 * admin sees exactly which file still has to be run in the Supabase SQL Editor.
 */
export const EXPECTED_SCHEMA_VERSION = 8;

export const MIGRATION_FILES: { version: number; file: string; title: string }[] = [
  { version: 1, file: "001_core_tables.sql", title: "جدول‌های اصلی" },
  { version: 2, file: "002_security_rls.sql", title: "قوانین دسترسی" },
  { version: 3, file: "003_public_booking_functions.sql", title: "رزرو و خرید" },
  { version: 4, file: "004_admin_functions.sql", title: "توابع مدیر کل" },
  { version: 5, file: "005_storage_realtime_errors.sql", title: "عکس، همگام‌سازی، گزارش خطا" },
  { version: 6, file: "006_password_digits.sql", title: "اعداد فارسی در رمز عبور" },
  { version: 7, file: "007_jalali_month_quota.sql", title: "سهمیه‌ی ماهانه با ماه شمسی" },
  { version: 8, file: "008_restore_guard.sql", title: "برگرداندن نوبت لغوشده بدون تداخل" },
];

/**
 * Files still to run. `current` is null when the version function itself is
 * missing (fresh project or 005 never ran): then everything is listed — all
 * files are safe to run again.
 */
export function pendingMigrations(current: number | null): typeof MIGRATION_FILES {
  if (current === null) return MIGRATION_FILES;
  return MIGRATION_FILES.filter((m) => m.version > current);
}
