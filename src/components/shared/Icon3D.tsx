import { APP_VERSION, BASE_PATH } from "@/lib/backend/config";

/** هر آپلود آدرس تازه‌ای برای آیکون‌ها می‌سازد تا مرورگر نسخه‌ی قدیمی یا خالی را نشان ندهد */
const ICON_VERSION = encodeURIComponent(APP_VERSION);

/** نام آیکون‌های رنگی (Fluent Emoji مایکروسافت، مجوز MIT) — فایل‌ها در public/icons/fluent */
export type Icon3DName =
  | "nail-polish"
  | "woman-getting-haircut"
  | "lotion-bottle"
  | "eye"
  | "lipstick"
  | "lotus"
  | "cherry-blossom"
  | "spiral-calendar"
  | "busts-in-silhouette"
  | "scissors"
  | "woman"
  | "bell"
  | "framed-picture"
  | "mobile-phone"
  | "gear"
  | "gem-stone"
  | "credit-card"
  | "key"
  | "magnifying-glass-tilted-left"
  | "bar-chart"
  | "package"
  | "barber-pole"
  | "money-bag"
  | "check-mark-button"
  | "hourglass-not-done"
  | "telephone-receiver"
  | "round-pushpin"
  | "camera"
  | "warning"
  | "floppy-disk"
  | "sunrise"
  | "sun"
  | "sunset"
  | "party-popper"
  | "seedling"
  | "spiral-notepad"
  | "link"
  | "waving-hand"
  | "receipt"
  | "bouquet"
  | "alarm-clock"
  | "light-bulb"
  | "house";

/** آیکون رنگی برجسته. همیشه تزئینی است؛ متن کنارش معنی را می‌رساند. */
export function Icon3D({ name, size = 24, className = "" }: { name: Icon3DName; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export, plain SVG files
    <img
      src={`${BASE_PATH}/icons/fluent/${name}.svg?v=${ICON_VERSION}`}
      width={size}
      height={size}
      alt=""
      aria-hidden
      draggable={false}
      decoding="async"
      className={`select-none shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
