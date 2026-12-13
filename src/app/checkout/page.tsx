"use client";

import { Suspense, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  BRAND_ACCENTS,
  PLAN_PRESETS,
  USD_TO_TOMAN,
  calculateOrderPriceUsd,
} from "@/lib/extensions";
import { formatPrice, isValidIranPhone } from "@/lib/format";
import { ExtensionKey, PlanId, PurchaseOrder, SalonExtensions } from "@/lib/types";
import { errorMessage, getBackend } from "@/lib/backend";

function CheckoutContent() {
  const searchParams = useSearchParams();
  const initialPlan = (searchParams.get("plan") || "growth") as PlanId;
  const initialQuota = Number(searchParams.get("quota") || 100);
  const initialSms = Number(searchParams.get("sms") || 0);
  const initialExtParam = searchParams.get("ext") || "";

  const [tab, setTab] = useState<"order" | "track">("order");
  const [planId, setPlanId] = useState<PlanId>(initialPlan);
  const [usdRate, setUsdRate] = useState<number>(USD_TO_TOMAN);
  const backend = useMemo(() => getBackend(), []);
  const [paymentCard, setPaymentCard] = useState({
    cardNumber: "",
    holderName: "",
    bankName: "",
  });
  const [copiedCard, setCopiedCard] = useState(false);

  // Order Form
  const [salonName, setSalonName] = useState("");
  const [salonSlug, setSalonSlug] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [accentColor, setAccentColor] = useState("#9F1239");
  const [paymentRef, setPaymentRef] = useState("");
  const [payerCardLast4, setPayerCardLast4] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<PurchaseOrder | null>(null);

  // Track Order State
  const [trackQuery, setTrackQuery] = useState("");
  const [trackPhone, setTrackPhone] = useState("");
  const [trackError, setTrackError] = useState("");
  const [trackResults, setTrackResults] = useState<PurchaseOrder[] | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);

  const trackId = useId();
  const planSelectId = useId();
  const salonNameId = useId();
  const salonSlugId = useId();
  const ownerPhoneId = useId();
  const trackPhoneId = useId();
  const paymentRefId = useId();
  const cardLast4Id = useId();

  useEffect(() => {
    backend
      .getPlatformSettings()
      .then((d) => {
        setUsdRate(d.usdToTomanRate);
        setPaymentCard(d.paymentCard);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [backend]);

  const customExtensions = useMemo<SalonExtensions>(() => {
    const keys = new Set(initialExtParam.split(",").filter(Boolean) as ExtensionKey[]);
    return {
      online_booking: keys.has("online_booking"),
      quota_boost: keys.has("quota_boost"),
      customer_directory: keys.has("customer_directory"),
      smart_retention: keys.has("smart_retention"),
      reminders: keys.has("reminders"),
      portfolio: keys.has("portfolio"),
    };
  }, [initialExtParam]);

  const orderSummary = useMemo(() => {
    if (planId === "custom") {
      const usd = calculateOrderPriceUsd("custom", customExtensions, {
        maxMonthlyBookings: initialQuota,
        maxStaff: initialQuota === 0 ? 0 : initialQuota >= 300 ? 10 : 4,
        maxMonthlySms: initialSms,
      });
      return {
        title: "پلن اختصاصی (ماژولار)",
        amountToman: usd * usdRate,
        extensions: customExtensions,
        quota: {
          maxMonthlyBookings: initialQuota,
          maxStaff: initialQuota === 0 ? 0 : initialQuota >= 300 ? 10 : 4,
          maxMonthlySms: initialSms,
        },
      };
    }
    const preset = PLAN_PRESETS.find((p) => p.id === planId) || PLAN_PRESETS[1];
    return {
      title: preset.name,
      amountToman: preset.basePriceUsd * usdRate,
      extensions: preset.extensions,
      quota: preset.quota,
    };
  }, [planId, customExtensions, initialQuota, initialSms, usdRate]);

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const order = await backend.createOrder({
        salonName,
        salonSlug,
        ownerPhone,
        accentColor,
        planId,
        extensions: orderSummary.extensions,
        quota: orderSummary.quota,
        paymentRef,
        payerCardLast4,
      });
      setSubmittedOrder(order);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setTrackError("");
    if (!trackQuery.trim() || !isValidIranPhone(trackPhone)) {
      setTrackError("کد سفارش و شماره موبایلی را که هنگام خرید وارد کردید بنویسید.");
      return;
    }
    setTrackLoading(true);
    try {
      setTrackResults(await backend.trackOrder(trackQuery, trackPhone));
    } catch (err) {
      setTrackError(errorMessage(err));
    } finally {
      setTrackLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#FCF8F7] text-[#26131B] pb-16">
      <header className="bg-white/85 backdrop-blur-md border-b border-[#EDE2DF] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2D111C] to-[#8B324F] text-[#F3E6D8] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-[#26131B]">
                ثبت سفارش و پرداخت اشتراک
              </h1>
              <p className="text-xs text-[#6E5A62] mt-0.5">
                پس از واریز وجه و ثبت شماره پیگیری تراکنش، سالن شما تایید و فعال می‌شود
              </p>
            </div>
          </div>
          <Link
            href="/plans"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EDE2DF] bg-white hover:bg-[#F8ECF0]/60 text-xs font-bold text-[#26131B] shrink-0 transition"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت به پلن‌ها</span>
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-7 space-y-6">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="ثبت یا پیگیری سفارش"
          className="inline-flex gap-2 bg-white p-1.5 rounded-2xl border border-[#EDE2DF] shadow-[0_6px_20px_-12px_rgba(38,19,27,0.12)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "order"}
            onClick={() => setTab("order")}
            className={`relative px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === "order"
                ? "bg-[#2D111C] text-[#F3E6D8] after:content-[''] after:absolute after:inset-x-3 after:bottom-1 after:h-[2px] after:rounded-full after:bg-[#C69C6D]"
                : "text-[#6E5A62] hover:text-[#26131B]"
            }`}
          >
            ثبت سفارش جدید
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "track"}
            onClick={() => setTab("track")}
            className={`relative px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === "track"
                ? "bg-[#2D111C] text-[#F3E6D8] after:content-[''] after:absolute after:inset-x-3 after:bottom-1 after:h-[2px] after:rounded-full after:bg-[#C69C6D]"
                : "text-[#6E5A62] hover:text-[#26131B]"
            }`}
          >
            پیگیری وضعیت سفارش
          </button>
        </div>

        {tab === "track" ? (
          <div className="bg-white rounded-3xl p-6 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5">
            <div>
              <h2 className="text-sm font-extrabold text-[#26131B]">
                پیگیری وضعیت پرداخت و فعال‌سازی سالن
              </h2>
              <p className="text-xs text-[#6E5A62] mt-0.5">
                کد سفارش و شماره موبایلی را که هنگام خرید وارد کردید بنویسید.
              </p>
            </div>
            <form onSubmit={handleTrack} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5">
              <div className="relative flex-1">
                <label htmlFor={trackId} className="sr-only">
                  کد رهگیری سفارش یا شماره موبایل
                </label>
                <Search className="w-4 h-4 text-[#9A858D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={trackId}
                  type="text"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  dir="ltr"
                  placeholder="کد سفارش، مثل ORD-123456"
                  className="w-full pr-10 pl-3.5 py-3 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/60 text-base text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                />
              </div>
              <label htmlFor={trackPhoneId} className="sr-only">
                شماره موبایل
              </label>
              <input
                id={trackPhoneId}
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="شماره موبایل 0912..."
                className="w-full px-3.5 py-3 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/60 text-base text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
              />
              <button
                type="submit"
                disabled={trackLoading}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white text-xs font-bold cursor-pointer hover:opacity-95 transition"
              >
                {trackLoading ? "در حال بررسی..." : "بررسی"}
              </button>
            </form>
            {trackError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {trackError}
              </div>
            )}

            {trackResults !== null && (
              <div className="space-y-3">
                {trackResults.length === 0 ? (
                  <div className="text-center py-8 text-xs text-[#6E5A62] bg-[#FCF8F7] rounded-2xl border border-[#EDE2DF]">
                    سفارشی با این مشخصات پیدا نشد.
                  </div>
                ) : (
                  trackResults.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 rounded-2xl border border-[#EDE2DF] bg-[#FCF8F7]/70 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-extrabold text-sm text-[#26131B]">{ord.salonName}</div>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                            ord.status === "approved"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : ord.status === "rejected"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {ord.status === "approved" ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : ord.status === "rejected" ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {ord.status === "approved"
                              ? "تایید و فعال شده"
                              : ord.status === "rejected"
                              ? "رد شده"
                              : "در انتظار تایید پرداخت"}
                          </span>
                        </span>
                      </div>
                      <div className="text-xs text-[#6E5A62]">
                        کد سفارش: <strong dir="ltr" className="text-[#26131B]">{ord.orderCode}</strong> • مبلغ:{" "}
                        <strong className="text-[#26131B]">{formatPrice(ord.amountToman)}</strong> • پیگیری بانکی:{" "}
                        <span dir="ltr">{ord.paymentRef}</span>
                      </div>
                      {ord.status === "approved" && (
                        <Link
                          href="/login"
                          className="inline-block px-4 py-2 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white text-xs font-bold"
                        >
                          ورود به دفتر نوبت سالن
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : submittedOrder ? (
          <div className="bg-white rounded-3xl p-7 sm:p-8 border border-[#EDE2DF] shadow-[0_14px_40px_-16px_rgba(38,19,27,0.14)] text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#F3E6D8]/70 border border-[#E5CFB6] text-[#8B5E34] flex items-center justify-center mx-auto">
              <Clock className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-[#26131B]">
                سفارش شما ثبت شد و در انتظار تایید پرداخت است
              </h2>
              <p className="text-xs text-[#6E5A62] leading-relaxed">
                به‌محض بررسی و تایید فیش واریزی، سالن «{submittedOrder.salonName}» فعال می‌شود و رمز ورود
                پنل مدیریت از طرف پشتیبانی به شماره‌ی {submittedOrder.ownerPhone} اعلام می‌شود. کد سفارش را
                نگه دارید.
              </p>
            </div>
            <div className="bg-[#FCF8F7] rounded-2xl px-6 py-4 border border-[#EDE2DF] inline-block">
              <div className="text-[11px] text-[#6E5A62]">کد رهگیری سفارش شما</div>
              <div className="text-xl font-black text-[#8B324F] mt-1 tracking-wider" dir="ltr">
                {submittedOrder.orderCode}
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setTrackQuery(submittedOrder.orderCode);
                  setTrackPhone(submittedOrder.ownerPhone);
                  setTab("track");
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white text-xs font-bold cursor-pointer"
              >
                پیگیری وضعیت سفارش
              </button>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-xl border border-[#EDE2DF] hover:bg-[#FCF8F7] text-xs font-bold text-[#6E5A62]"
              >
                بازگشت به صفحه اصلی
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="space-y-5">
            {/* Plan Selector + Luxury Velvet-Rose & Gold Bank Card */}
            <div className="bg-white rounded-3xl p-6 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#6E5A62]">پلن انتخابی شما</div>
                  <div className="text-base font-black text-[#26131B] mt-0.5">
                    {orderSummary.title}
                  </div>
                </div>
                {planId !== "custom" && (
                  <div className="flex items-center gap-2">
                    <label htmlFor={planSelectId} className="sr-only">
                      تغییر پلن انتخابی
                    </label>
                    <select
                      id={planSelectId}
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value as PlanId)}
                      className="px-3.5 py-2 rounded-xl border border-[#EDE2DF] text-xs font-bold bg-[#FCF8F7] text-[#26131B] focus:outline-none focus:border-[#8B324F]"
                    >
                      {PLAN_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatPrice(p.basePriceUsd * usdRate)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Luxury Velvet-Rose & Champagne Gold Bank Card */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2D111C] via-[#591E33] to-[#8B324F] text-white p-6 shadow-[0_20px_45px_-16px_rgba(45,17,28,0.6)] border border-[#C69C6D]/40 space-y-5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-[#C69C6D]/20 blur-2xl"
                />
                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {/* Gold EMV Chip */}
                    <span
                      aria-hidden="true"
                      className="w-9 h-7 rounded-lg bg-gradient-to-br from-[#F3E6D8] via-[#C69C6D] to-[#9A7248] border border-white/30 shadow-inner inline-block"
                    />
                    <span className="text-xs text-[#F3E6D8] font-semibold flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#C69C6D]" />
                      <span>مبلغ قابل پرداخت (ماهانه)</span>
                    </span>
                  </div>
                  <span className="text-lg sm:text-xl font-black text-[#F3E6D8]">
                    {formatPrice(orderSummary.amountToman)}
                  </span>
                </div>

                <div className="relative pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#E6CED7]">
                      کارت مقصد واریز: {paymentCard.bankName} — {paymentCard.holderName}
                    </div>
                    <div
                      className="text-lg sm:text-xl font-mono font-bold tracking-widest text-white"
                      dir="ltr"
                    >
                      {paymentCard.cardNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(paymentCard.cardNumber.replaceAll("-", ""));
                      setCopiedCard(true);
                      setTimeout(() => setCopiedCard(false), 2000);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3E6D8]/15 hover:bg-[#F3E6D8]/25 border border-[#C69C6D]/40 text-[#F3E6D8] text-xs font-bold cursor-pointer self-start transition"
                  >
                    {copiedCard ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#C69C6D]" />
                    )}
                    <span>{copiedCard ? "کپی شد" : "کپی شماره کارت"}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Salon Details + Payment Verification Fields */}
            <div className="bg-white rounded-3xl p-6 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5">
              <h2 className="text-sm font-extrabold text-[#26131B]">
                اطلاعات سالن و تایید واریز وجه
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={salonNameId} className="block text-xs font-bold text-[#26131B] mb-1.5">
                    نام سالن زیبایی *
                  </label>
                  <input
                    id={salonNameId}
                    name="organization"
                    type="text"
                    required
                    value={salonName}
                    onChange={(e) => setSalonName(e.target.value)}
                    placeholder="مثلاً: استودیو زیبایی یاس"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-xs text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                  />
                </div>
                <div>
                  <label htmlFor={salonSlugId} className="block text-xs font-bold text-[#26131B] mb-1.5">
                    آدرس انگلیسی سالن (Slug) *
                  </label>
                  <input
                    id={salonSlugId}
                    type="text"
                    required
                    dir="ltr"
                    spellCheck={false}
                    value={salonSlug}
                    onChange={(e) => setSalonSlug(e.target.value)}
                    placeholder="yas-beauty"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-xs text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                  />
                </div>
                <div>
                  <label htmlFor={ownerPhoneId} className="block text-xs font-bold text-[#26131B] mb-1.5">
                    شماره موبایل مدیر *
                  </label>
                  <input
                    id={ownerPhoneId}
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    dir="ltr"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="09123456789"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-xs text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                  />
                </div>
                <div>
                  <label htmlFor={paymentRefId} className="block text-xs font-bold text-[#26131B] mb-1.5">
                    شماره پیگیری تراکنش / فیش واریزی *
                  </label>
                  <input
                    id={paymentRefId}
                    type="text"
                    required
                    dir="ltr"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="شماره ارجاع یا پیگیری بانکی"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-xs text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                  />
                </div>
                <div>
                  <label htmlFor={cardLast4Id} className="block text-xs font-bold text-[#26131B] mb-1.5">
                    ۴ رقم آخر کارت واریزکننده (اختیاری)
                  </label>
                  <input
                    id={cardLast4Id}
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    dir="ltr"
                    value={payerCardLast4}
                    onChange={(e) => setPayerCardLast4(e.target.value)}
                    placeholder="مثلاً 8910"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-xs text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
                  />
                </div>
              </div>

              <div>
                <div className="block text-xs font-bold text-[#26131B] mb-2">رنگ برند سالن</div>
                <div className="flex flex-wrap gap-2.5">
                  {BRAND_ACCENTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      aria-pressed={accentColor === c.hex}
                      onClick={() => setAccentColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-8 h-8 rounded-full cursor-pointer transition ${
                        accentColor === c.hex
                          ? "ring-2 ring-offset-2 ring-[#8B324F] scale-110"
                          : "hover:scale-105"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-3 rounded-xl font-medium"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 text-white text-sm font-bold cursor-pointer disabled:opacity-60 transition shadow-[0_12px_28px_-10px_rgba(139,50,79,0.55)]"
              >
                {submitting ? "در حال ثبت سفارش..." : "ثبت سفارش و ارسال برای تایید پرداخت"}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#FCF8F7] text-xs text-[#6E5A62]">
          در حال بارگذاری...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
