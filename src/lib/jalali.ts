// تقویم شمسی (جلالی)
// همین الگوریتم در دیتابیس هم هست (supabase/migrations/007_jalali_month_quota.sql)
// تا سهمیه‌ی ماهانه در برنامه و سرور دقیقاً یکسان شمرده شود.

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

const div = (a: number, b: number) => Math.floor(a / b);

/** میلادی ← شمسی */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gDaysBeforeMonth = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 + 365 * gy + div(gy2 + 3, 4) - div(gy2 + 99, 100) + div(gy2 + 399, 400) + gd + gDaysBeforeMonth[gm - 1];
  let jy = -1595 + 33 * div(days, 12053);
  days %= 12053;
  jy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    jy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

/** شمسی ← میلادی */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const jy2 = jy + 1595;
  let days =
    -355668 + 365 * jy2 + div(jy2, 33) * 8 + div((jy2 % 33) + 3, 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * div(days, 146097);
  days %= 146097;
  if (days > 36524) {
    days -= 1;
    gy += 100 * div(days, 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }
  gy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    gy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gd > monthDays[gm]) {
    gd -= monthDays[gm];
    gm += 1;
  }
  return [gy, gm + 1, gd];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function isoFromParts(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

function isoParts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d];
}

/** تاریخ میلادی YYYY-MM-DD ← [سال، ماه، روز] شمسی */
export function isoToJalali(iso: string): [number, number, number] {
  return gregorianToJalali(...isoParts(iso));
}

/** [سال، ماه، روز] شمسی ← تاریخ میلادی YYYY-MM-DD */
export function jalaliToIso(jy: number, jm: number, jd: number): string {
  return isoFromParts(...jalaliToGregorian(jy, jm, jd));
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  // اسفند: ۲۹ یا ۳۰ روز (سال کبیسه)
  const start = new Date(...toDateArgs(jalaliToGregorian(jy, 12, 1)));
  const next = new Date(...toDateArgs(jalaliToGregorian(jy + 1, 1, 1)));
  return Math.round((next.getTime() - start.getTime()) / 86_400_000);
}

function toDateArgs([y, m, d]: [number, number, number]): [number, number, number, number] {
  return [y, m - 1, d, 12];
}

/** کلید ماه شمسی، مثلاً "1405-09" — برای شمردن سهمیه‌ی ماهانه */
export function jalaliMonthKey(iso: string): string {
  const [jy, jm] = isoToJalali(iso);
  return `${jy}-${pad(jm)}`;
}

/** نام ماه و سال شمسی، مثلاً «آذر ۱۴۰۵» (ارقام انگلیسی؛ برای نمایش با toPersianDigits) */
export function jalaliMonthTitle(jy: number, jm: number): string {
  return `${JALALI_MONTHS[jm - 1]} ${jy}`;
}

/** امروز به وقت دستگاه، به‌صورت YYYY-MM-DD میلادی */
export function todayIsoLocal(now: Date = new Date()): string {
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** روز هفته (۰ = یکشنبه … ۶ = شنبه، مثل Date.getDay) */
export function weekdayOfIso(iso: string): number {
  return new Date(...toDateArgs(isoParts(iso))).getDay();
}
