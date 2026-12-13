"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Crown, Layers, Minus, Sliders, Sparkles, Table2 } from "lucide-react";
import {
  EXTENSION_CATALOG,
  PLAN_PRESETS,
  USD_TO_TOMAN,
  calculateMonthlyPriceUsd,
} from "@/lib/extensions";
import { formatPrice, toPersianDigits } from "@/lib/format";
import { Salon, SalonExtensions } from "@/lib/types";
import { getBackend } from "@/lib/backend";

type PlansTab = "presets" | "compare" | "custom";

const COMPARISON_ROWS: {
  label: string;
  starter: string | boolean;
  growth: string | boolean;
  pro: string | boolean;
}[] = [
  { label: "سقف نوبت ماهانه", starter: "تا ۱۰۰ نوبت", growth: "تا ۳۰۰ نوبت", pro: "تا ۶۰۰ نوبت" },
  { label: "تعداد متخصصین فعال", starter: "تا ۲ نفر", growth: "تا ۶ نفر", pro: "تا ۱۵ نفر" },
  { label: "دفتر نوبت دیجیتال (تلفنی و حضوری)", starter: true, growth: true, pro: true },
  { label: "اتصال دقیق خدمت به متخصص و شیفت مجزا", starter: true, growth: true, pro: true },
  { label: "لوگو و رنگ برند اختصاصی سالن", starter: true, growth: true, pro: true },
  { label: "صفحه رزرو آنلاین + پوستر QR اختصاصی", starter: false, growth: true, pro: true },
  { label: "گالری نمونه کارها در صفحه سالن", starter: false, growth: true, pro: true },
  { label: "پیامک خدماتی یادآور نوبت", starter: "ندارد", growth: "۳۰۰ پیامک / ماه", pro: "۶۰۰ پیامک / ماه" },
  { label: "بانک اطلاعات مشتریان (CRM)", starter: false, growth: false, pro: true },
  { label: "یادآوری دوره‌ای هوشمند (موعد ترمیم)", starter: false, growth: false, pro: true },
];

export default function PlansPage() {
  const [tab, setTab] = useState<PlansTab>("presets");
  const [usdRate, setUsdRate] = useState<number>(USD_TO_TOMAN);
  const quotaSelectId = useId();

  const [customExtensions, setCustomExtensions] = useState<SalonExtensions>({
    online_booking: true,
    quota_boost: false,
    customer_directory: false,
    smart_retention: false,
    reminders: true,
    portfolio: false,
  });
  const [customQuotaBookings, setCustomQuotaBookings] = useState<number>(100);
  const [customSmsQuota, setCustomSmsQuota] = useState<number>(300);

  useEffect(() => {
    getBackend()
      .getPlatformSettings()
      .then((d) => setUsdRate(d.usdToTomanRate))
      .catch(() => {
        /* prices fall back to the default dollar rate */
      });
  }, []);

  const customTotalToman = useMemo(() => {
    const usd = calculateMonthlyPriceUsd({
      extensions: customExtensions,
      quota: {
        maxMonthlyBookings: customQuotaBookings,
        maxStaff: 6,
        maxMonthlySms: customSmsQuota,
      },
    } as Salon);
    return usd * usdRate;
  }, [customExtensions, customQuotaBookings, customSmsQuota, usdRate]);

  const customCheckoutHref = useMemo(() => {
    const enabledKeys = Object.entries(customExtensions)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .join(",");
    return `/checkout?plan=custom&quota=${customQuotaBookings}&sms=${customSmsQuota}&ext=${encodeURIComponent(
      enabledKeys
    )}`;
  }, [customExtensions, customQuotaBookings, customSmsQuota]);

  return (
    <div className="min-h-dvh bg-[#FCF8F7] text-[#26131B] pb-16">
      <header className="bg-white/85 backdrop-blur-md border-b border-[#EDE2DF] sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2D111C] to-[#8B324F] text-[#F3E6D8] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-[#26131B]">
                پلن‌ها، مقایسه و ساخت اشتراک
              </h1>
              <p className="text-xs text-[#6E5A62] mt-0.5">
                تعرفه‌ها بر اساس نیاز واقعی سالن شما — شفاف و به تومان
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/demo"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8ECF0] hover:bg-[#F1DDE4] text-[#8B324F] text-xs font-bold shrink-0 transition"
            >
              <span>تست دموی دفتر سالن</span>
            </Link>
            <Link
              href="/"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EDE2DF] bg-white hover:bg-[#F8ECF0]/60 text-xs font-bold text-[#26131B] shrink-0 transition"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 mt-7 space-y-6">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="نمای پلن‌ها"
          className="inline-flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-[#EDE2DF] shadow-[0_6px_20px_-12px_rgba(38,19,27,0.12)]"
        >
          {[
            { id: "presets", label: "پلن‌های آماده", icon: Layers },
            { id: "compare", label: "مقایسه امکانات", icon: Table2 },
            { id: "custom", label: "ساخت پلن اختصاصی", icon: Sliders },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id as PlansTab)}
                className={`relative flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#2D111C] text-[#F3E6D8] shadow-sm after:content-[''] after:absolute after:inset-x-3 after:bottom-1 after:h-[2px] after:rounded-full after:bg-[#C69C6D]"
                    : "text-[#6E5A62] hover:text-[#26131B] hover:bg-[#FCF8F7]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Presets (Toman Only!) */}
        {tab === "presets" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {PLAN_PRESETS.map((plan) => {
              const isFeatured = plan.id === "growth";
              const priceToman = plan.basePriceUsd * usdRate;
              return (
                <div
                  key={plan.id}
                  className={`rounded-3xl p-6 border flex flex-col justify-between gap-6 transition ${
                    isFeatured
                      ? "bg-gradient-to-b from-[#2D111C] via-[#3A1524] to-[#26131B] text-white border-[#C69C6D]/60 shadow-[0_24px_60px_-20px_rgba(45,17,28,0.6)] ring-1 ring-[#C69C6D]/30 relative"
                      : "bg-white text-[#26131B] border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold">{plan.name}</span>
                      {isFeatured && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#C69C6D] text-[#26131B] shrink-0">
                          <Crown className="w-3 h-3" />
                          <span>پیشنهادی</span>
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs leading-relaxed ${
                        isFeatured ? "text-[#E6CED7]" : "text-[#6E5A62]"
                      }`}
                    >
                      {plan.subtitle}
                    </p>
                    <div className="pt-2">
                      <div
                        className={`text-2xl font-black ${
                          isFeatured ? "text-[#F3E6D8]" : "text-[#26131B]"
                        }`}
                      >
                        {formatPrice(priceToman)}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          isFeatured ? "text-[#C69C6D]" : "text-[#6E5A62]"
                        }`}
                      >
                        اشتراک ماهانه
                      </div>
                    </div>
                  </div>

                  <ul
                    className={`space-y-2.5 text-xs pt-4 border-t ${
                      isFeatured ? "border-white/15" : "border-[#EDE2DF]"
                    }`}
                  >
                    <li className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isFeatured
                            ? "bg-[#C69C6D]/20 text-[#C69C6D]"
                            : "bg-[#F8ECF0] text-[#8B324F]"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <span>
                        تا {toPersianDigits(plan.quota.maxMonthlyBookings)} نوبت در ماه •{" "}
                        {toPersianDigits(plan.quota.maxStaff)} متخصص
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isFeatured
                            ? "bg-[#C69C6D]/20 text-[#C69C6D]"
                            : "bg-[#F8ECF0] text-[#8B324F]"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <span>
                        {plan.extensions.online_booking
                          ? "رزرو آنلاین + پوستر QR اختصاصی"
                          : "دفتر نوبت دیجیتال (فقط ورود منشی/مدیر)"}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          isFeatured
                            ? "bg-[#C69C6D]/20 text-[#C69C6D]"
                            : "bg-[#F8ECF0] text-[#8B324F]"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <span>
                        {plan.includedSms > 0
                          ? `${toPersianDigits(plan.includedSms)} پیامک خدماتی در ماه`
                          : "بدون پیامک"}
                      </span>
                    </li>
                    {plan.extensions.smart_retention && (
                      <li className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 bg-[#F8ECF0] text-[#8B324F]">
                          <Check className="w-3 h-3" />
                        </span>
                        <span>بانک مشتریان + یادآوری هوشمند ترمیم</span>
                      </li>
                    )}
                  </ul>

                  <Link
                    href={`/checkout?plan=${plan.id}`}
                    className={`w-full py-3 rounded-2xl text-xs font-bold text-center transition ${
                      isFeatured
                        ? "bg-[#F3E6D8] text-[#2D111C] hover:bg-white shadow-sm"
                        : "bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white hover:opacity-95"
                    }`}
                  >
                    انتخاب و خرید این پلن
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {/* Tab 2: Boutique Comparison Matrix */}
        {tab === "compare" && (
          <div
            tabIndex={0}
            role="region"
            aria-label="جدول مقایسه پلن‌ها"
            className="bg-white rounded-3xl border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] overflow-x-auto"
          >
            <table className="w-full text-right border-separate border-spacing-0 min-w-[640px]">
              <caption className="sr-only">جدول مقایسه امکانات پلن‌های سالن‌یار</caption>
              <thead className="sticky top-0 z-10 text-xs font-extrabold">
                <tr>
                  <th
                    scope="col"
                    className="py-4 px-5 text-right bg-[#FCF8F7] text-[#26131B] border-b border-[#EDE2DF]"
                  >
                    امکانات و ظرفیت
                  </th>
                  <th
                    scope="col"
                    className="py-4 px-4 text-center bg-[#FCF8F7] text-[#26131B] border-b border-[#EDE2DF]"
                  >
                    <div>شروع</div>
                    <div className="text-[11px] font-bold text-[#6E5A62] mt-0.5">
                      {formatPrice(PLAN_PRESETS[0].basePriceUsd * usdRate)}
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-4 px-4 text-center bg-[#2D111C] text-[#F3E6D8] border-b border-[#4D2334]"
                  >
                    <div className="inline-flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-[#C69C6D]" />
                      <span>رشد (پیشنهادی)</span>
                    </div>
                    <div className="text-[11px] font-bold text-[#C69C6D] mt-0.5">
                      {formatPrice(PLAN_PRESETS[1].basePriceUsd * usdRate)}
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-4 px-4 text-center bg-[#FCF8F7] text-[#26131B] border-b border-[#EDE2DF]"
                  >
                    <div>حرفه‌ای</div>
                    <div className="text-[11px] font-bold text-[#6E5A62] mt-0.5">
                      {formatPrice(PLAN_PRESETS[2].basePriceUsd * usdRate)}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="group hover:bg-[#FCF8F7]/80 transition">
                    <th
                      scope="row"
                      className="py-3.5 px-5 font-semibold text-[#26131B] text-right border-b border-[#EDE2DF]/70"
                    >
                      {row.label}
                    </th>
                    {(["starter", "growth", "pro"] as const).map((col) => {
                      const val = row[col];
                      const isGrowth = col === "growth";
                      return (
                        <td
                          key={col}
                          className={`py-3.5 px-4 text-center border-b border-[#EDE2DF]/70 ${
                            isGrowth ? "bg-[#F8ECF0]/45" : ""
                          }`}
                        >
                          {typeof val === "boolean" ? (
                            val ? (
                              <span
                                aria-label="دارد"
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-full mx-auto ${
                                  isGrowth
                                    ? "bg-[#8B324F] text-white"
                                    : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <Minus
                                className="w-4 h-4 text-[#D3BFC6] mx-auto"
                                aria-label="ندارد"
                              />
                            )
                          ) : (
                            <span
                              className={`font-bold ${
                                isGrowth ? "text-[#2D111C]" : "text-[#26131B]"
                              }`}
                            >
                              {val}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Custom Plan Builder (Toman Only!) */}
        {tab === "custom" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {EXTENSION_CATALOG.map((ext) => {
                const active = customExtensions[ext.key];
                return (
                  <button
                    key={ext.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setCustomExtensions((prev) => ({ ...prev, [ext.key]: !prev[ext.key] }))
                    }
                    className={`p-4 rounded-2xl border text-right transition cursor-pointer flex items-start justify-between gap-3 ${
                      active
                        ? "bg-gradient-to-br from-[#2D111C] to-[#4A1C2F] text-white border-[#C69C6D]/60 shadow-[0_12px_30px_-14px_rgba(45,17,28,0.5)]"
                        : "bg-white text-[#26131B] border-[#EDE2DF] hover:border-[#8B324F]/50 shadow-[0_6px_20px_-14px_rgba(38,19,27,0.12)]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-extrabold">{ext.title}</div>
                      <p
                        className={`text-[11px] leading-relaxed ${
                          active ? "text-[#E6CED7]" : "text-[#6E5A62]"
                        }`}
                      >
                        {ext.description}
                      </p>
                      <div
                        className={`text-[11px] font-bold pt-1 ${
                          active ? "text-[#C69C6D]" : "text-[#8B324F]"
                        }`}
                      >
                        +{formatPrice(ext.monthlyPriceUsd * usdRate)} / ماه
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 text-[11px] transition ${
                        active
                          ? "bg-[#C69C6D] border-[#C69C6D] text-[#26131B] font-bold"
                          : "border-[#D9C7C2] text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="bg-white rounded-3xl p-6 border border-[#EDE2DF] shadow-[0_14px_40px_-16px_rgba(38,19,27,0.14)] space-y-5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-extrabold text-[#26131B]">خلاصه پلن اختصاصی شما</div>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#F8ECF0] text-[#8B324F]">
                  ماژولار
                </span>
              </div>

              <div>
                <label
                  htmlFor={quotaSelectId}
                  className="block text-xs font-bold text-[#6E5A62] mb-1.5"
                >
                  سقف نوبت ماهانه
                </label>
                <select
                  id={quotaSelectId}
                  value={customQuotaBookings}
                  onChange={(e) => setCustomQuotaBookings(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] text-xs font-semibold bg-[#FCF8F7] text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                >
                  <option value={100}>تا ۱۰۰ نوبت / ماه (پایه)</option>
                  <option value={200}>تا ۲۰۰ نوبت / ماه</option>
                  <option value={300}>تا ۳۰۰ نوبت / ماه</option>
                  <option value={600}>تا ۶۰۰ نوبت / ماه</option>
                  <option value={0}>نامحدود VIP</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6E5A62] mb-1.5">
                  بسته پیامک خدماتی ماهانه
                </label>
                <select
                  value={customSmsQuota}
                  onChange={(e) => setCustomSmsQuota(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] text-xs font-semibold bg-[#FCF8F7] text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                >
                  <option value={0}>بدون پیامک (۰ عدد)</option>
                  <option value={300}>بسته ۳۰۰ پیامک در ماه</option>
                  <option value={600}>بسته ۶۰۰ پیامک در ماه</option>
                  <option value={1000}>بسته ۱٬۰۰۰ پیامک در ماه</option>
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-[#FCF8F7] border border-[#EDE2DF] space-y-1">
                <div className="text-xs text-[#6E5A62]">جمع مبلغ اشتراک ماهانه</div>
                <div className="text-xl font-black text-[#26131B]">
                  {formatPrice(customTotalToman)}
                </div>
              </div>

              <Link
                href={customCheckoutHref}
                className="block w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 text-white text-xs font-bold text-center transition shadow-[0_10px_25px_-10px_rgba(139,50,79,0.55)]"
              >
                ادامه و خرید پلن اختصاصی
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
