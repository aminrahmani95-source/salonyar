"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import {
  AtSign,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Lock,
  MapPin,
  Moon,
  Phone,
  Search,
  Settings,
  Sparkles,
  Sun,
  Sunset,
  Users,
  XCircle,
} from "lucide-react";
import { Appointment, PortfolioItem, Salon, Service, Staff } from "@/lib/types";
import {
  DayOption,
  PERSIAN_WEEKDAYS,
  STATUS_META,
  formatDuration,
  formatPersianDate,
  formatPrice,
  getNextDays,
  isValidIranPhone,
  toPersianDigits,
} from "@/lib/format";
import {
  buildDaySlotsForService,
  getEligibleStaffForService,
  minutesToTime,
  timeToMinutes,
} from "@/lib/scheduling";
import { SalonLogo } from "@/components/shared/SalonLogo";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ToastRegion, useToasts } from "@/components/shared/ToastRegion";
import { errorMessage, getBackend, type Backend } from "@/lib/backend";
import { useLiveReload } from "@/lib/useLiveReload";
import { salonAdminHref } from "@/lib/paths";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

interface PublicBookingClientProps {
  slug: string;
  /** Sample-data backend for the demo link on the home page. */
  backend?: Backend;
}

export function PublicBookingClient({ slug, backend: backendProp }: PublicBookingClientProps) {
  const [mode, setMode] = useState<"book" | "track">("book");
  const [step, setStep] = useState<number>(1);

  const [salon, setSalon] = useState<Salon | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const [days, setDays] = useState<DayOption[]>([]);
  const [serviceSearch, setServiceSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("همه");
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string>("any");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Appointment | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Tracker state
  const [trackCode, setTrackCode] = useState("");
  const [trackPhone, setTrackPhone] = useState("");
  const [trackError, setTrackError] = useState("");
  const [trackResults, setTrackResults] = useState<Appointment[] | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [confirmCancelApt, setConfirmCancelApt] = useState<Appointment | null>(null);
  const { toasts, pushToast, dismissToast } = useToasts();

  const trackInputId = useId();
  const trackPhoneId = useId();
  const backend = useMemo(() => backendProp ?? getBackend(), [backendProp]);
  const serviceSearchId = useId();

  const [loadError, setLoadError] = useState("");

  const loadSalon = useCallback(async () => {
    try {
      const data = await backend.getPublicSalon(slug);
      if (!data) {
        setNotFound(true);
        return;
      }
      setLoadError("");
      setSalon(data.salon);
      setServices(data.services.filter((s) => s.active));
      setStaff(data.staff.filter((st) => st.active));
      // only taken time slots — no other customers' names or numbers
      setAppointments(data.busy);
      setPortfolio(data.portfolio);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [backend, slug]);

  // free times are refreshed when the customer returns to the page or the internet comes back
  // (guests cannot subscribe to live changes: they are not allowed to read bookings)
  useLiveReload(backend, [], null, loadSalon, !!salon);

  useEffect(() => {
    const nextDays = getNextDays(14);
    setDays(nextDays);
    if (nextDays.length > 0) setSelectedDate(nextDays[0].value);
    loadSalon();
  }, [loadSalon]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(services.map((s) => s.category)));
    return ["همه", ...cats];
  }, [services]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchCat = selectedCategory === "همه" || s.category === selectedCategory;
      const q = serviceSearch.trim().toLowerCase();
      return (
        matchCat &&
        (!q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
      );
    });
  }, [services, selectedCategory, serviceSearch]);

  // STRICTLY filter specialists by selected service!
  const eligibleStaff = useMemo(() => {
    if (!selectedService) return [];
    return getEligibleStaffForService(selectedService, staff);
  }, [selectedService, staff]);

  const daySlots = useMemo(() => {
    if (!salon || !selectedService || !selectedDate) return [];
    return buildDaySlotsForService({
      salon,
      service: selectedService,
      date: selectedDate,
      staffId: selectedStaffId,
      staffList: staff,
      appointments,
      services,
    });
  }, [salon, selectedService, selectedDate, selectedStaffId, staff, appointments, services]);

  const groupedSlots = useMemo(() => {
    return {
      morning: daySlots.filter((s) => s.period === "morning"),
      afternoon: daySlots.filter((s) => s.period === "afternoon"),
      evening: daySlots.filter((s) => s.period === "evening"),
    };
  }, [daySlots]);

  const availableCount = useMemo(
    () => daySlots.filter((s) => s.available).length,
    [daySlots]
  );

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedService || !selectedDate || !selectedTime) return;
    if (!isValidIranPhone(customerPhone)) {
      setError("لطفاً شماره موبایل معتبر وارد کنید (مثال: 09123456789).");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const data = await backend.bookAppointment(slug, {
        customerName,
        customerPhone,
        serviceId: selectedService.id,
        staffId: selectedStaffId,
        date: selectedDate,
        time: selectedTime,
        notes,
        source: "online",
      });
      setConfirmed(data);
      setTrackCode(data.trackingCode);
      setTrackPhone(data.customerPhone);
      setAppointments((prev) => [data, ...prev]);
    } catch (err) {
      setError(errorMessage(err));
      // the slot may have just been taken: refresh the free times
      void loadSalon();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSearchTrack(e: React.FormEvent) {
    e.preventDefault();
    setTrackError("");
    if (!trackCode.trim() || !isValidIranPhone(trackPhone)) {
      setTrackError("کد رهگیری و شماره موبایلی را که با آن نوبت گرفته‌اید وارد کنید.");
      return;
    }
    setTrackLoading(true);
    try {
      setTrackResults(await backend.trackAppointments(slug, trackCode, trackPhone));
    } catch (err) {
      setTrackError(errorMessage(err));
    } finally {
      setTrackLoading(false);
    }
  }

  async function handleCancelApt(id: string) {
    try {
      const updated = await backend.cancelAppointmentPublic(slug, trackCode, trackPhone, id);
      setTrackResults((prev) => (prev ? prev.map((a) => (a.id === id ? updated : a)) : prev));
      setConfirmCancelApt(null);
      pushToast("نوبت شما با موفقیت لغو شد", "info");
      void loadSalon();
    } catch (err) {
      setConfirmCancelApt(null);
      pushToast(errorMessage(err), "error");
    }
  }


  function downloadIcs(apt: Appointment) {
    const endTime = minutesToTime(timeToMinutes(apt.time) + apt.durationMinutes);
    const [y, m, d] = apt.date.split("-");
    const [hh, mm] = apt.time.split(":");
    const [eh, em] = endTime.split(":");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      `DTSTART:${y}${m}${d}T${hh}${mm}00`,
      `DTEND:${y}${m}${d}T${eh}${em}00`,
      `SUMMARY:${selectedService?.name || "نوبت زیبایی"} - ${salon?.name || ""}`,
      `LOCATION:${salon?.address || ""}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nobat-${apt.trackingCode}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas">
        <div className="flex items-center gap-2 text-xs font-semibold text-muted">
          <Sparkles className="w-4 h-4 text-[#C69C6D] animate-pulse" />
          <span>در حال بارگذاری صفحه سالن...</span>
        </div>
      </div>
    );
  }

  if (loadError && !salon) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <p className="text-base font-bold text-ink">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadSalon();
          }}
          className="px-5 py-3 rounded-2xl bg-brand-fill text-white text-sm font-bold cursor-pointer"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }

  if (notFound || !salon) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas px-4">
        <div className="bg-surface rounded-3xl p-8 border border-line shadow-[0_14px_40px_-16px_rgba(38,19,27,0.14)] text-center max-w-sm space-y-3">
          <div className="text-base font-extrabold text-ink">سالن یافت نشد</div>
          <p className="text-xs text-muted">آدرس واردشده معتبر نیست.</p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white text-xs font-bold"
          >
            بازگشت به صفحه اصلی
          </Link>
        </div>
      </div>
    );
  }

  const accent = salon.branding.accentColor || "#8B324F";
  const accentVar = { "--salon-accent": accent } as React.CSSProperties;

  // GATED: If online_booking extension is OFF for this salon
  if (!salon.extensions.online_booking) {
    return (
      <div className="min-h-dvh bg-canvas silk-ambient flex items-center justify-center px-4">
        <div className="bg-surface rounded-3xl p-8 border border-line shadow-[0_20px_50px_-20px_rgba(38,19,27,0.16)] max-w-md w-full text-center space-y-5">
          <div className="flex justify-center">
            <SalonLogo
              name={salon.name}
              logoUrl={salon.branding.logoUrl}
              accentColor={accent}
              size="lg"
            />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-ink">{salon.name}</h1>
            <p className="text-xs text-muted mt-1">{salon.tagline}</p>
          </div>
          <div className="p-4 rounded-2xl bg-canvas border border-line space-y-2">
            <Lock className="w-5 h-5 text-brand mx-auto" />
            <div className="text-xs font-bold text-ink">
              رزرو آنلاین برای این سالن فعال نیست
            </div>
            <p className="text-[11px] text-muted">
              این سالن فعلاً فقط به‌صورت تلفنی یا حضوری نوبت‌دهی انجام می‌دهد.
            </p>
          </div>
          {salon.phone && (
            <a
              href={`tel:${salon.phone}`}
              style={{ backgroundColor: accent }}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl text-white text-xs font-bold shadow-sm hover:opacity-95 transition"
            >
              <Phone className="w-4 h-4" />
              <span>تماس با سالن ({salon.phone})</span>
            </a>
          )}
          <Link
            href={salonAdminHref(salon.slug)}
            className="block text-xs font-semibold text-muted hover:text-ink transition"
          >
            ورود مدیر به دفتر نوبت سالن
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink pb-28">
      {/* Luxury Branded Header */}
      <header className="bg-surface/90 backdrop-blur-md border-b border-line relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: accent }}
        />
        <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <SalonLogo
                name={salon.name}
                logoUrl={salon.branding.logoUrl}
                accentColor={accent}
                size="lg"
              />
              <div>
                <h1 className="text-lg sm:text-xl font-black text-ink">{salon.name}</h1>
                <p className="text-xs text-muted mt-0.5">{salon.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Link
              href={salonAdminHref(salon.slug)}
              className="flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-line bg-canvas hover:bg-blush/60 text-ink shrink-0 transition"
            >
              <Settings className="w-3.5 h-3.5 text-brand" />
              <span className="hidden sm:inline">دفتر سالن</span>
            </Link>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
            {salon.address && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 salon-accent-icon" style={accentVar} />
                {salon.address}
              </span>
            )}
            {salon.phone && (
              <a
                href={`tel:${salon.phone}`}
                className="flex items-center gap-1.5 hover:text-ink transition"
              >
                <Phone className="w-3.5 h-3.5 salon-accent-icon" style={accentVar} />
                <span dir="ltr">{salon.phone}</span>
              </a>
            )}
            {salon.instagram && (
              <a
                href={`https://instagram.com/${salon.instagram}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 hover:text-ink transition"
              >
                <AtSign className="w-3.5 h-3.5 salon-accent-icon" style={accentVar} />
                <span dir="ltr">{salon.instagram}</span>
              </a>
            )}
          </div>

          <div
            role="tablist"
            aria-label="حالت رزرو یا پیگیری نوبت"
            className="inline-flex bg-canvas border border-line p-1 rounded-2xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "book"}
              onClick={() => setMode("book")}
              style={mode === "book" ? { backgroundColor: accent } : undefined}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                mode === "book" ? "text-white shadow-xs" : "text-muted hover:text-ink"
              }`}
            >
              رزرو نوبت
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "track"}
              onClick={() => setMode("track")}
              style={mode === "track" ? { backgroundColor: accent } : undefined}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                mode === "track" ? "text-white shadow-xs" : "text-muted hover:text-ink"
              }`}
            >
              پیگیری نوبت من
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-5 space-y-5">
        {/* Portfolio Strip (only if portfolio extension is active) */}
        {mode === "book" && !confirmed && step === 1 && salon.extensions.portfolio && portfolio.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-ink">نمونه کارهای اخیر سالن</div>
              <span className="text-[11px] text-muted">گالری اختصاصی</span>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {portfolio.map((item) => (
                <div
                  key={item.id}
                  className="w-44 shrink-0 bg-surface rounded-2xl overflow-hidden border border-line shadow-[0_8px_22px_-14px_rgba(38,19,27,0.16)]"
                >
                  <div className="aspect-[4/3] w-full bg-canvas">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="text-[11px] font-bold text-ink truncate">{item.title}</div>
                    <div className="text-[10px] text-muted">{item.category}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {mode === "track" ? (
          <div className="bg-surface rounded-3xl p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-4">
            <h2 className="text-base font-extrabold text-ink">پیگیری و لغو نوبت</h2>
            <p className="text-sm text-muted leading-relaxed">
              کد رهگیری‌ای که بعد از رزرو گرفتید و شماره موبایلتان را وارد کنید.
            </p>
            <form onSubmit={handleSearchTrack} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
              <label htmlFor={trackInputId} className="sr-only">
                کد رهگیری نوبت
              </label>
              <input
                id={trackInputId}
                type="text"
                dir="ltr"
                autoComplete="off"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="کد رهگیری (مثلاً SN-123456)"
                className="px-3.5 py-3 rounded-xl border border-line bg-canvas/60 text-base text-right text-ink focus:bg-surface focus:outline-none focus:border-brand"
              />
              <label htmlFor={trackPhoneId} className="sr-only">
                شماره موبایل
              </label>
              <input
                id={trackPhoneId}
                type="tel"
                inputMode="tel"
                dir="ltr"
                autoComplete="tel"
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="شماره موبایل 0912..."
                className="px-3.5 py-3 rounded-xl border border-line bg-canvas/60 text-base text-right text-ink focus:bg-surface focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={trackLoading}
                style={{ backgroundColor: accent }}
                className="px-5 py-3 rounded-xl text-white text-sm font-bold cursor-pointer hover:opacity-95 transition disabled:opacity-60"
              >
                {trackLoading ? "در حال جستجو..." : "جستجو"}
              </button>
            </form>
            {trackError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {trackError}
              </div>
            )}

            {trackResults !== null && (
              <div className="space-y-2.5">
                {trackResults.length === 0 ? (
                  <div className="text-center py-6 text-xs text-muted bg-canvas rounded-2xl border border-line">
                    نوبتی با این کد و شماره پیدا نشد. هر دو را دوباره بررسی کنید.
                  </div>
                ) : (
                  trackResults.map((apt) => {
                    const srv = services.find((s) => s.id === apt.serviceId);
                    const stf = staff.find((s) => s.id === apt.staffId);
                    const meta = STATUS_META[apt.status];
                    return (
                      <div
                        key={apt.id}
                        className="p-4 rounded-2xl border border-line bg-canvas/70 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-ink">
                            {srv?.name || "خدمت زیبایی"}
                          </span>
                          <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-xs text-muted">
                          {formatPersianDate(apt.date)} • ساعت {toPersianDigits(apt.time)} •{" "}
                          {stf?.name || "-"}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-line">
                          <span className="text-[11px] font-mono text-muted" dir="ltr">
                            {apt.trackingCode}
                          </span>
                          {(apt.status === "pending" || apt.status === "confirmed") && (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelApt(apt)}
                              className="flex items-center gap-1 text-xs font-bold text-rose-700 hover:text-rose-800 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>لغو نوبت</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        ) : confirmed ? (
          <div className="bg-surface rounded-3xl p-6 sm:p-8 border border-line shadow-[0_14px_40px_-16px_rgba(38,19,27,0.14)] text-center space-y-5">
            <div className="w-15 h-15 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-lg font-black text-ink">نوبت شما ثبت شد</h2>
              <p className="text-xs text-muted mt-1">
                کد پیگیری را برای مراجعات بعدی نزد خود نگه دارید.
              </p>
            </div>

            <div className="bg-canvas rounded-2xl p-4 border border-line flex items-center justify-between">
              <div className="text-right">
                <div className="text-[11px] text-muted">کد پیگیری</div>
                <div className="text-base font-black text-ink" dir="ltr">
                  {confirmed.trackingCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(confirmed.trackingCode);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-surface border border-line hover:bg-blush/60 text-xs font-bold text-ink cursor-pointer transition"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? "کپی شد" : "کپی"}</span>
              </button>
            </div>

            <div className="divide-y divide-line text-xs text-right">
              <div className="py-2.5 flex justify-between">
                <span className="text-muted">خدمت</span>
                <span className="font-bold text-ink">{selectedService?.name}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-muted">متخصص</span>
                <span className="font-bold text-ink">
                  {staff.find((s) => s.id === confirmed.staffId)?.name || "-"}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-muted">تاریخ و ساعت</span>
                <span className="font-bold text-ink">
                  {formatPersianDate(confirmed.date)} • {toPersianDigits(confirmed.time)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => downloadIcs(confirmed)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-2xl border border-line hover:bg-canvas text-ink text-xs font-bold cursor-pointer transition"
              >
                <CalendarPlus className="w-4 h-4 text-brand" />
                <span>افزودن به تقویم</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmed(null);
                  setSelectedService(null);
                  setSelectedTime("");
                  setStep(1);
                }}
                style={{ backgroundColor: accent }}
                className="py-3 rounded-2xl text-white text-xs font-bold cursor-pointer hover:opacity-95 transition"
              >
                رزرو نوبت جدید
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Editorial Step Indicator */}
            <nav
              aria-label="مراحل رزرو نوبت"
              className="bg-surface rounded-2xl p-3 border border-line shadow-[0_8px_24px_-14px_rgba(38,19,27,0.1)] flex items-center justify-between text-xs"
            >
              {[
                { id: 1, label: "خدمت" },
                { id: 2, label: "متخصص" },
                { id: 3, label: "زمان" },
                { id: 4, label: "ثبت" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-current={step === s.id ? "step" : undefined}
                  disabled={s.id > step}
                  onClick={() => s.id <= step && setStep(s.id)}
                  className="flex items-center gap-1.5 font-bold cursor-pointer disabled:opacity-45 disabled:cursor-default"
                >
                  <span
                    style={step === s.id ? { backgroundColor: accent } : undefined}
                    className={`w-6 h-6 rounded-full text-[11px] flex items-center justify-center transition ${
                      step > s.id
                        ? "bg-emerald-600 text-white"
                        : step === s.id
                        ? "text-white shadow-xs"
                        : "bg-canvas border border-line text-muted"
                    }`}
                  >
                    {step > s.id ? <Check className="w-3 h-3" /> : toPersianDigits(s.id)}
                  </span>
                  <span className={step === s.id ? "text-ink" : "text-muted"}>
                    {s.label}
                  </span>
                </button>
              ))}
            </nav>

            {/* STEP 1: Services */}
            {step === 1 && (
              <section className="bg-surface rounded-3xl p-5 sm:p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-extrabold text-ink">انتخاب خدمت</h2>
                  <div className="relative sm:w-56">
                    <label htmlFor={serviceSearchId} className="sr-only">
                      جستجوی خدمت
                    </label>
                    <Search className="w-4 h-4 text-faint absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={serviceSearchId}
                      type="text"
                      value={serviceSearch}
                      onChange={(e) => setServiceSearch(e.target.value)}
                      placeholder="جستجوی خدمت..."
                      className="w-full pr-9 pl-3 py-2 rounded-xl border border-line bg-canvas/60 text-xs text-ink focus:bg-surface focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      style={selectedCategory === cat ? { backgroundColor: accent } : undefined}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                        selectedCategory === cat
                          ? "text-white shadow-xs"
                          : "bg-canvas border border-line text-muted hover:text-ink"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredServices.map((srv) => {
                    const active = selectedService?.id === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setSelectedService(srv);
                          setSelectedStaffId("any");
                          setSelectedTime("");
                        }}
                        style={
                          active
                            ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}` }
                            : undefined
                        }
                        className={`text-right p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                          active
                            ? "bg-canvas"
                            : "bg-surface border-line hover:border-[#C69C6D]"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-bold text-sm text-ink">{srv.name}</h3>
                            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-blush text-brand shrink-0">
                              {srv.category}
                            </span>
                          </div>
                          {srv.description && (
                            <p className="text-xs text-muted mt-1 line-clamp-2">{srv.description}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-2.5 border-t border-line/80 text-xs">
                          <span className="flex items-center gap-1 text-muted">
                            <Clock className="w-3.5 h-3.5" />
                            {formatDuration(srv.durationMinutes)}
                          </span>
                          <span className="font-extrabold text-ink">{formatPrice(srv.price)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* STEP 2: Eligible Specialists ONLY */}
            {step === 2 && selectedService && (
              <section className="bg-surface rounded-3xl p-5 sm:p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-ink">
                      انتخاب متخصص برای «{selectedService.name}»
                    </h2>
                    <p className="text-xs text-muted mt-0.5">
                      فقط متخصصینی نمایش داده می‌شوند که این خدمت را انجام می‌دهند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="flex items-center gap-1 text-xs font-bold text-muted hover:text-ink cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>تغییر</span>
                  </button>
                </div>

                {eligibleStaff.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-canvas border border-line text-center text-xs text-muted">
                    متخصصی برای این خدمت تعریف نشده است.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStaffId("any");
                        setSelectedTime("");
                      }}
                      style={
                        selectedStaffId === "any"
                          ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}` }
                          : undefined
                      }
                      className={`p-4 rounded-2xl border text-right transition cursor-pointer flex items-center gap-3 ${
                        selectedStaffId === "any"
                          ? "bg-canvas"
                          : "border-line hover:border-[#C69C6D]"
                      }`}
                    >
                      <div
                        style={{ backgroundColor: accent }}
                        className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs"
                      >
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-bold text-sm text-ink">اولین متخصص آزاد</div>
                        <div className="text-xs text-muted">سریع‌ترین زمان خالی</div>
                      </div>
                    </button>

                    {eligibleStaff.map((st) => {
                      const active = selectedStaffId === st.id;
                      const workDayNames = PERSIAN_WEEKDAYS.filter((w) =>
                        st.schedule.workDays.includes(w.day)
                      )
                        .map((w) => w.short)
                        .join("، ");
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSelectedStaffId(st.id);
                            setSelectedTime("");
                          }}
                          style={
                            active
                              ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}` }
                              : undefined
                          }
                          className={`p-4 rounded-2xl border text-right transition cursor-pointer flex items-center gap-3 ${
                            active
                              ? "bg-canvas"
                              : "border-line hover:border-[#C69C6D]"
                          }`}
                        >
                          <div className="w-11 h-11 rounded-xl bg-blush border border-line text-brand font-extrabold flex items-center justify-center shrink-0">
                            {st.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-ink">{st.name}</div>
                            <div className="text-xs text-muted">{st.specialty}</div>
                            <div className="text-[10px] text-faint mt-1 truncate">
                              ساعت {toPersianDigits(st.schedule.startTime)} تا{" "}
                              {toPersianDigits(st.schedule.endTime)} • روزها: {workDayNames}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* STEP 3: Date & Time */}
            {step === 3 && selectedService && (
              <section className="bg-surface rounded-3xl p-5 sm:p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-ink">انتخاب روز و ساعت</h2>
                    <p className="text-xs text-muted mt-0.5">
                      {toPersianDigits(availableCount)} زمان آزاد در این روز
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="flex items-center gap-1 text-xs font-bold text-muted hover:text-ink cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>تغییر متخصص</span>
                  </button>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {days.map((d) => {
                    const active = selectedDate === d.value;
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d.value);
                          setSelectedTime("");
                        }}
                        style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                        className={`px-3.5 py-2.5 rounded-2xl border text-center min-w-[76px] transition cursor-pointer shrink-0 ${
                          active
                            ? "text-white shadow-xs"
                            : "border-line hover:border-[#C69C6D] bg-canvas/60 text-ink"
                        }`}
                      >
                        <div className={`text-[10px] ${active ? "text-white/85" : "text-faint"}`}>
                          {d.weekday}
                        </div>
                        <div className="text-sm font-extrabold mt-0.5">{d.dayNumber}</div>
                        <div className={`text-[10px] ${active ? "text-white/85" : "text-muted"}`}>
                          {d.monthLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-4">
                  {[
                    { key: "morning", label: "صبح", icon: Sun, list: groupedSlots.morning },
                    { key: "afternoon", label: "بعدازظهر", icon: Sunset, list: groupedSlots.afternoon },
                    { key: "evening", label: "عصر", icon: Moon, list: groupedSlots.evening },
                  ].map((group) => {
                    if (group.list.length === 0) return null;
                    const Icon = group.icon;
                    return (
                      <div key={group.key} className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                          <Icon className="w-3.5 h-3.5 text-[#C69C6D]" />
                          <span>{group.label}</span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                          {group.list.map((slot) => {
                            const active = selectedTime === slot.time;
                            return (
                              <button
                                key={slot.time}
                                type="button"
                                disabled={!slot.available}
                                onClick={() => setSelectedTime(slot.time)}
                                style={
                                  active
                                    ? { backgroundColor: accent, borderColor: accent }
                                    : undefined
                                }
                                className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                                  !slot.available
                                    ? "bg-canvas text-[#C8B7BE] border-line/70 line-through cursor-not-allowed"
                                    : active
                                    ? "text-white cursor-pointer shadow-xs"
                                    : "bg-surface text-ink border-line hover:border-brand cursor-pointer"
                                }`}
                              >
                                {toPersianDigits(slot.time)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {availableCount === 0 && (
                    <div className="p-4 rounded-2xl bg-canvas border border-line text-muted text-xs text-center font-medium">
                      در این تاریخ ساعت خالی موجود نیست. روز دیگری را انتخاب کنید.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* STEP 4: Simple Name + Phone (No CRM bloat) */}
            {step === 4 && selectedService && selectedTime && (
              <section className="bg-surface rounded-3xl p-5 sm:p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-ink">تایید نهایی نوبت</h2>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="flex items-center gap-1 text-xs font-bold text-muted hover:text-ink cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>تغییر ساعت</span>
                  </button>
                </div>

                <div className="bg-canvas rounded-2xl p-4 border border-line grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-muted">خدمت</div>
                    <div className="font-bold text-ink mt-0.5">{selectedService.name}</div>
                  </div>
                  <div>
                    <div className="text-muted">متخصص</div>
                    <div className="font-bold text-ink mt-0.5">
                      {selectedStaffId === "any"
                        ? "اولین متخصص آزاد"
                        : staff.find((s) => s.id === selectedStaffId)?.name}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted">زمان</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatPersianDate(selectedDate)} • {toPersianDigits(selectedTime)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted">هزینه</div>
                    <div className="font-extrabold text-brand mt-0.5">
                      {formatPrice(selectedService.price)}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleBook} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pub-cus-name" className="block text-[11px] font-bold text-ink mb-1.5">
                        نام و نام خانوادگی *
                      </label>
                      <input
                        id="pub-cus-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="مثلاً: مهسا علوی"
                        className="w-full px-3.5 py-3 rounded-xl border border-line text-sm text-ink bg-canvas/50 focus:bg-surface focus:outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="pub-cus-phone" className="block text-[11px] font-bold text-ink mb-1.5">
                        شماره موبایل *
                      </label>
                      <input
                        id="pub-cus-phone"
                        name="tel"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        enterKeyHint="done"
                        required
                        dir="ltr"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="09123456789"
                        className="w-full px-3.5 py-3 rounded-xl border border-line text-sm text-right text-ink bg-canvas/50 focus:bg-surface focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="pub-cus-notes" className="block text-[11px] font-bold text-ink mb-1.5">
                      توضیحات کوتاه (اختیاری)
                    </label>
                    <input
                      id="pub-cus-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="اگر نکته خاصی مد نظرتان هست بنویسید..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm text-ink bg-canvas/50 focus:bg-surface focus:outline-none focus:border-brand"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: accent }}
                    className="w-full py-3.5 rounded-2xl text-white text-sm font-bold cursor-pointer disabled:opacity-60 hover:opacity-95 transition shadow-sm"
                  >
                    {submitting ? "در حال ثبت..." : "ثبت قطعی نوبت"}
                  </button>
                </form>
              </section>
            )}
          </>
        )}
      </main>

      {/* Sticky Bottom Bar */}
      {mode === "book" && !confirmed && selectedService && step < 4 && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-line shadow-[0_-10px_30px_-15px_rgba(38,19,27,0.12)]">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-ink truncate">
                {selectedService.name}
              </div>
              <div className="text-[11px] text-muted mt-0.5">
                {formatPrice(selectedService.price)} • {formatDuration(selectedService.durationMinutes)}
              </div>
            </div>

            <button
              type="button"
              disabled={(step === 2 && eligibleStaff.length === 0) || (step === 3 && !selectedTime)}
              onClick={() => setStep((s) => s + 1)}
              style={{ backgroundColor: accent }}
              className="px-5 py-2.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 hover:opacity-95 transition shadow-xs"
            >
              <span>
                {step === 1
                  ? "ادامه: متخصص"
                  : step === 2
                  ? "ادامه: ساعت"
                  : selectedTime
                  ? "ادامه: ثبت نهایی"
                  : "ساعت را انتخاب کنید"}
              </span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmCancelApt)}
        title="لغو نوبت"
        description={`آیا مطمئن هستید که می‌خواهید نوبت کد ${confirmCancelApt?.trackingCode || ""} را لغو کنید؟`}
        confirmLabel="بله، لغو شود"
        cancelLabel="انصراف"
        onConfirm={() => confirmCancelApt && handleCancelApt(confirmCancelApt.id)}
        onCancel={() => setConfirmCancelApt(null)}
      />
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
