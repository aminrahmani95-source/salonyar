import { AppointmentStatus } from "./types";
import { JALALI_MONTHS, isoToJalali } from "./jalali";

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function toEnglishDigits(input: string): string {
  let out = input;
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(PERSIAN_DIGITS[i], String(i));
    out = out.replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return out;
}

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function normalizeIranPhone(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+98")) return "0" + digits.slice(3);
  if (digits.startsWith("98") && digits.length === 12) return "0" + digits.slice(2);
  return digits;
}

export function isValidIranPhone(raw: string): boolean {
  return /^09\d{9}$/.test(normalizeIranPhone(raw));
}

export function formatPrice(price: number): string {
  return new Intl.NumberFormat("fa-IR").format(price) + " تومان";
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${toPersianDigits(minutes)} دقیقه`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${toPersianDigits(h)} ساعت`;
  return `${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} دقیقه`;
}

export function formatPersianDate(isoDate: string): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d, 12, 0, 0);
  return new Intl.DateTimeFormat("fa-IR", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(dateObj);
}

export function getDayOfWeekFromIso(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

export const PERSIAN_WEEKDAYS: { day: number; label: string; short: string }[] = [
  { day: 6, label: "شنبه", short: "ش" },
  { day: 0, label: "یکشنبه", short: "ی" },
  { day: 1, label: "دوشنبه", short: "د" },
  { day: 2, label: "سه‌شنبه", short: "س" },
  { day: 3, label: "چهارشنبه", short: "چ" },
  { day: 4, label: "پنج‌شنبه", short: "پ" },
  { day: 5, label: "جمعه", short: "ج" },
];

export interface DayOption {
  value: string; // YYYY-MM-DD
  weekday: string;
  dayNumber: string;
  monthLabel: string;
  fullLabel: string;
  dayOfWeek: number;
}

export function getNextDays(count: number, baseDate: Date = new Date()): DayOption[] {
  const days: DayOption[] = [];
  const weekdayFmt = new Intl.DateTimeFormat("fa-IR", { weekday: "short" });
  const dayFmt = new Intl.DateTimeFormat("fa-IR", { day: "numeric" });
  const monthFmt = new Intl.DateTimeFormat("fa-IR", { month: "long" });
  const fullFmt = new Intl.DateTimeFormat("fa-IR", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  for (let i = 0; i < count; i++) {
    const d = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate() + i,
      12,
      0,
      0
    );
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    days.push({
      value: `${yyyy}-${mm}-${dd}`,
      weekday: i === 0 ? "امروز" : i === 1 ? "فردا" : weekdayFmt.format(d),
      dayNumber: dayFmt.format(d),
      monthLabel: monthFmt.format(d),
      fullLabel: fullFmt.format(d),
      dayOfWeek: d.getDay(),
    });
  }
  return days;
}

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: "در انتظار",
    badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
    dotClass: "bg-amber-500",
  },
  confirmed: {
    label: "تایید شده",
    badgeClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  completed: {
    label: "انجام شد",
    badgeClass: "bg-blush text-muted border border-line",
    dotClass: "bg-brand-fill",
  },
  cancelled: {
    label: "لغو شده",
    badgeClass: "bg-rose-50 text-rose-800 border border-rose-200",
    dotClass: "bg-rose-500",
  },
};

/** تاریخ کوتاه شمسی، مثلاً «۲۳ آذر» */
export function formatShortDate(isoDate: string): string {
  const [, jm, jd] = isoToJalali(isoDate);
  return `${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]}`;
}
