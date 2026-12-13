import { ExtensionKey, PlanId, Salon, SalonExtensions, SalonQuota } from "./types";

export const USD_TO_TOMAN = 300000;

export interface ExtensionMeta {
  key: ExtensionKey;
  title: string;
  description: string;
  monthlyPriceUsd: number;
  monthlyPrice: number;
}

export const EXTENSION_CATALOG: ExtensionMeta[] = [
  {
    key: "online_booking",
    title: "رزرو آنلاین و QR کد",
    description: "صفحه اختصاصی رزرو مشتری، لینک کوتاه و پوستر QR کد قابل چاپ",
    monthlyPriceUsd: 5,
    monthlyPrice: 5 * USD_TO_TOMAN,
  },
  {
    key: "quota_boost",
    title: "افزایش سهمیه سرور",
    description: "افزایش ظرفیت نوبت ماهانه سرور (هر پله +۱۰۰ نوبت)",
    monthlyPriceUsd: 3,
    monthlyPrice: 3 * USD_TO_TOMAN,
  },
  {
    key: "customer_directory",
    title: "بانک اطلاعات مشتریان",
    description: "ذخیره پرونده مشتریان، سوابق مراجعه و یادداشت‌های تخصصی",
    monthlyPriceUsd: 4,
    monthlyPrice: 4 * USD_TO_TOMAN,
  },
  {
    key: "smart_retention",
    title: "یادآوری دوره‌ای هوشمند",
    description: "محاسبه موعد ترمیم بعدی هر خدمت و ارسال پیام یادآوری/تخفیف",
    monthlyPriceUsd: 5,
    monthlyPrice: 5 * USD_TO_TOMAN,
  },
  {
    key: "reminders",
    title: "یادآور پیامکی نوبت (۳۰۰ پیامک)",
    description: "ارسال پیام تایید و یادآوری خودکار با خط خدماتی قبل از حضور",
    monthlyPriceUsd: 3,
    monthlyPrice: 3 * USD_TO_TOMAN,
  },
  {
    key: "portfolio",
    title: "گالری نمونه کارها",
    description: "نمایش تصاویر نمونه کارهای سالن در صفحه اختصاصی مشتری",
    monthlyPriceUsd: 2,
    monthlyPrice: 2 * USD_TO_TOMAN,
  },
];

export interface PlanPreset {
  id: PlanId;
  name: string;
  subtitle: string;
  basePriceUsd: number;
  basePrice: number;
  includedSms: number;
  quota: SalonQuota;
  extensions: SalonExtensions;
}

export const PLAN_PRESETS: PlanPreset[] = [
  {
    id: "starter",
    name: "شروع (دفتر نوبت دیجیتال)",
    subtitle: "فقط ثبت نوبت تلفنی و حضوری توسط منشی سالن",
    basePriceUsd: 8,
    basePrice: 8 * USD_TO_TOMAN,
    includedSms: 0,
    quota: { maxMonthlyBookings: 100, maxStaff: 2, maxMonthlySms: 0 },
    extensions: {
      online_booking: false,
      quota_boost: false,
      customer_directory: false,
      smart_retention: false,
      reminders: false,
      portfolio: false,
    },
  },
  {
    id: "growth",
    name: "رشد (رزرو آنلاین + QR)",
    subtitle: "دفتر نوبت + صفحه رزرو آنلاین مشتری + ۳۰۰ پیامک یادآور",
    basePriceUsd: 15,
    basePrice: 15 * USD_TO_TOMAN,
    includedSms: 300,
    quota: { maxMonthlyBookings: 300, maxStaff: 6, maxMonthlySms: 300 },
    extensions: {
      online_booking: true,
      quota_boost: true,
      customer_directory: false,
      smart_retention: false,
      reminders: true,
      portfolio: true,
    },
  },
  {
    id: "pro",
    name: "حرفه‌ای (CRM + یادآوری ترمیم)",
    subtitle: "تمام اکستنشن‌ها + بانک مشتری + ۶۰۰ پیامک و یادآوری هوشمند",
    basePriceUsd: 25,
    basePrice: 25 * USD_TO_TOMAN,
    includedSms: 600,
    quota: { maxMonthlyBookings: 600, maxStaff: 15, maxMonthlySms: 600 },
    extensions: {
      online_booking: true,
      quota_boost: true,
      customer_directory: true,
      smart_retention: true,
      reminders: true,
      portfolio: true,
    },
  },
];

export function calculateMonthlyPriceUsd(salon: Salon): number {
  const baseUsd = 8; // Starter notebook core
  const extUsd = EXTENSION_CATALOG.reduce(
    (sum, ext) => sum + (salon.extensions[ext.key] ? ext.monthlyPriceUsd : 0),
    0
  );

  let quotaTierUsd = 0;
  if (salon.quota.maxMonthlyBookings === 200) quotaTierUsd = 3;
  else if (salon.quota.maxMonthlyBookings === 300) quotaTierUsd = 5;
  else if (salon.quota.maxMonthlyBookings === 500 || salon.quota.maxMonthlyBookings === 600) {
    quotaTierUsd = 8;
  } else if (salon.quota.maxMonthlyBookings === 0) {
    quotaTierUsd = 14;
  }

  let smsPackUsd = 0;
  const smsLimit = salon.quota.maxMonthlySms ?? 0;
  if (smsLimit === 300) smsPackUsd = 3;
  else if (smsLimit === 600) smsPackUsd = 5;
  else if (smsLimit >= 1000) smsPackUsd = 8;

  return baseUsd + extUsd + quotaTierUsd + smsPackUsd;
}

export function calculateMonthlyPrice(
  salon: Salon,
  usdRate: number = USD_TO_TOMAN
): number {
  return calculateMonthlyPriceUsd(salon) * usdRate;
}

export const BRAND_ACCENTS = [
  { id: "obsidian", label: "مشکی کلاسیک", hex: "#18181B" },
  { id: "rose", label: "رز تیره", hex: "#9F1239" },
  { id: "emerald", label: "سبز زمردی", hex: "#065F46" },
  { id: "plum", label: "آلبالویی بنفش", hex: "#6B21A8" },
  { id: "bronze", label: "برنز طلایی", hex: "#92400E" },
  { id: "slate", label: "طوسی سنگی", hex: "#334155" },
];

/**
 * Price of a purchase order in USD. Presets cost their fixed base price; a custom
 * plan is priced per extension/quota. MUST stay identical to the SQL function
 * public.calc_order_price_usd (supabase/migrations/003_public_booking_functions.sql),
 * because the server recomputes the amount and ignores what the browser sends.
 */
export function calculateOrderPriceUsd(
  planId: PlanId,
  extensions: SalonExtensions,
  quota: SalonQuota
): number {
  const preset = PLAN_PRESETS.find((p) => p.id === planId);
  if (preset) return preset.basePriceUsd;
  return calculateMonthlyPriceUsd({ extensions, quota } as Salon);
}
