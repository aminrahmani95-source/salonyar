"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Lock,
  Phone,
  Search,
  Settings,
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
import { Icon3D } from "@/components/shared/Icon3D";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { beautyKind } from "@/lib/beauty";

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
          <span className="w-4 h-4 rounded-full border-2 border-line border-t-brand animate-spin" aria-hidden />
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
        <div className="bg-surface rounded-2xl p-8 border border-line text-center max-w-sm space-y-3">
          <div className="text-base font-bold text-ink">سالن یافت نشد</div>
          <p className="text-xs text-muted">آدرس واردشده معتبر نیست.</p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-brand-fill text-white text-xs font-bold"
          >
            بازگشت به صفحه اصلی
          </Link>
        </div>
      </div>
    );
  }

  const accent = salon.branding.accentColor || "#8B324F";
  const accentVar = { "--salon-accent": accent } as React.CSSProperties;
  // عکس بالای صفحه: اولین نمونه‌کار سالن؛ اگر نبود، رنگ سالن به‌صورت ملایم
  const cover = salon.extensions.portfolio && portfolio.length > 0 ? portfolio[0].imageUrl : "";
  const coverBg = { background: `color-mix(in oklab, ${accent} 16%, var(--surface))` } as React.CSSProperties;

  // GATED: If online_booking extension is OFF for this salon
  if (!salon.extensions.online_booking) {
    return (
      <div className="min-h-dvh bg-canvas silk-ambient flex items-center justify-center px-4">
        <div className="bg-surface rounded-2xl p-8 border border-line max-w-md w-full text-center space-y-5">
          <div className="flex justify-center">
            <SalonLogo
              name={salon.name}
              logoUrl={salon.branding.logoUrl}
              accentColor={accent}
              size="lg"
            />
          </div>
          <div>
            <h1 className="text-lg font-bold text-ink">{salon.name}</h1>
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
              className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl text-white text-xs font-bold hover:opacity-95 transition"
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
      {/* سربرگ: عکس سالن، لوگو، نام و اطلاعات تماس */}
      <header className="bg-surface border-b border-line">
        <div className="relative h-32 sm:h-44 overflow-hidden" style={coverBg}>
          {cover && <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover" />}
          <div className="absolute top-3 inset-x-3 flex items-center justify-end gap-2">
            <div className="rounded-xl bg-surface/90 backdrop-blur">
              <ThemeToggle />
            </div>
            <Link
              href={salonAdminHref(salon.slug)}
              className="h-9 px-3 rounded-xl bg-surface/90 backdrop-blur border border-line text-xs font-bold text-ink-2 flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden />
              <span>ورود سالن</span>
            </Link>
          </div>
        </div>
        <div className="max-w-3xl mx-auto px-4">
          <div className="-mt-8 sm:-mt-10 relative w-fit rounded-2xl ring-4 ring-surface">
            <SalonLogo name={salon.name} logoUrl={salon.branding.logoUrl} accentColor={accent} size="lg" />
          </div>
          <div className="pt-3 pb-4 space-y-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-ink">{salon.name}</h1>
              {salon.tagline && <p className="text-sm text-muted mt-0.5">{salon.tagline}</p>}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
              {salon.address && (
                <span className="flex items-center gap-1.5">
                  <Icon3D name="round-pushpin" size={18} />
                  {salon.address}
                </span>
              )}
              {salon.phone && (
                <a href={`tel:${salon.phone}`} className="flex items-center gap-1.5 py-1.5 hover:text-ink transition">
                  <Icon3D name="telephone-receiver" size={18} />
                  <span dir="ltr">{salon.phone}</span>
                </a>
              )}
              {salon.instagram && (
                <a
                  href={`https://instagram.com/${salon.instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 py-1.5 hover:text-ink transition"
                >
                  <Icon3D name="camera" size={18} />
                  <span dir="ltr">{salon.instagram}</span>
                </a>
              )}
            </div>
          </div>
          <div role="tablist" aria-label="حالت رزرو یا پیگیری نوبت" className="flex gap-6">
            {(
              [
                { id: "book", label: "رزرو نوبت" },
                { id: "track", label: "پیگیری نوبت من" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={mode === t.id}
                onClick={() => setMode(t.id)}
                className={`pb-3 text-sm border-b-2 -mb-px cursor-pointer transition ${
                  mode === t.id ? "border-ink text-ink font-bold" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-5 space-y-5">
        {/* Portfolio Strip (only if portfolio extension is active) */}
        {mode === "book" && !confirmed && step === 1 && salon.extensions.portfolio && portfolio.length > 0 && (
          <section className="space-y-2.5" aria-label="نمونه‌کارهای سالن">
            <h2 className="text-sm font-bold text-ink">نمونه‌کارها</h2>
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable strip must be reachable by keyboard */}
            <div tabIndex={0} className="flex gap-3 overflow-x-auto no-scrollbar pb-1 rounded-xl focus-visible:outline-2 focus-visible:outline-brand">
              {portfolio.map((item) => (
                <div
                  key={item.id}
                  className="w-36 shrink-0 bg-surface rounded-xl overflow-hidden border border-line"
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
          <div className="bg-surface rounded-xl p-5 border border-line space-y-4">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Icon3D name="magnifying-glass-tilted-left" size={26} />
              پیگیری و لغو نوبت
            </h2>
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
                  <div className="text-center py-6 text-sm text-muted bg-canvas rounded-2xl border border-line flex flex-col items-center gap-2">
                    <Icon3D name="spiral-notepad" size={36} />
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
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-ink flex items-center gap-2">
                            <CategoryIcon kind={beautyKind(srv?.category, srv?.name)} size={34} rounded="rounded-xl" />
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
          <div className="bg-surface rounded-xl p-5 sm:p-8 border border-line text-center space-y-5">
            <div className="flex justify-center">
              <Icon3D name="party-popper" size={64} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">نوبت شما ثبت شد</h2>
              <p className="text-xs text-muted mt-1">
                کد پیگیری را برای مراجعات بعدی نزد خود نگه دارید.
              </p>
            </div>

            <div className="bg-canvas rounded-2xl p-4 border border-line flex items-center justify-between">
              <div className="text-right">
                <div className="text-[11px] text-muted">کد پیگیری</div>
                <div className="text-base font-bold text-ink" dir="ltr">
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
            {/* مراحل رزرو */}
            <nav aria-label="مراحل رزرو نوبت" className="flex items-center gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((x) => x - 1)}
                  aria-label="مرحله‌ی قبل"
                  className="w-9 h-9 rounded-lg border border-line bg-surface flex items-center justify-center text-ink-2 hover:bg-mist cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink" aria-current="step">
                    {["انتخاب خدمت", "انتخاب متخصص", "روز و ساعت", "اطلاعات شما"][step - 1]}
                  </span>
                  <span className="text-faint">
                    مرحله‌ی {toPersianDigits(step)} از ۴
                  </span>
                </div>
                <div className="h-1 rounded-full bg-line overflow-hidden">
                  <div className="h-full rounded-full transition-all salon-accent-fill" style={{ ...accentVar, width: `${step * 25}%`, backgroundColor: accent }} />
                </div>
              </div>
            </nav>

            {/* STEP 1: Services */}
            {step === 1 && (
              <section className="space-y-4">
                <div>
                  <p className="text-sm text-muted">سلام، خوش آمدید</p>
                  <h2 className="text-lg font-bold text-ink">چه کاری برایتان انجام دهیم؟</h2>
                </div>

                <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1" role="group" aria-label="دسته‌بندی خدمات">
                  {categories.map((cat) => {
                    const on = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSelectedCategory(cat)}
                        className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] cursor-pointer"
                      >
                        <span
                          className={`w-16 h-16 rounded-[22px] flex items-center justify-center transition border-2 ${
                            on ? "border-brand" : "border-transparent"
                          } ${cat === "همه" ? "bg-surface" : ""}`}
                        >
                          {cat === "همه" ? (
                            <Icon3D name="bouquet" size={34} />
                          ) : (
                            <CategoryIcon kind={beautyKind(cat)} size={60} rounded="rounded-[20px]" />
                          )}
                        </span>
                        <span className={`text-xs truncate max-w-full ${on ? "text-ink font-bold" : "text-muted"}`}>{cat}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative">
                  <label htmlFor={serviceSearchId} className="sr-only">
                    جستجوی خدمت
                  </label>
                  <Search className="w-4 h-4 text-faint absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
                  <input
                    id={serviceSearchId}
                    type="search"
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="جستجوی خدمت"
                    className="w-full h-11 pr-10 pl-3 rounded-2xl border border-line bg-surface text-sm text-ink focus:outline-none focus:border-brand"
                  />
                </div>

                {filteredServices.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted flex flex-col items-center gap-2">
                    <Icon3D name="magnifying-glass-tilted-left" size={40} />
                    خدمتی با این نام پیدا نشد.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {filteredServices.map((srv) => {
                      const active = selectedService?.id === srv.id;
                      return (
                        <li key={srv.id}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setSelectedService(srv);
                              setSelectedStaffId("any");
                              setSelectedTime("");
                            }}
                            className={`w-full text-right p-3 rounded-2xl border flex items-center gap-3 transition cursor-pointer ${
                              active ? "bg-blush border-brand" : "bg-surface border-line hover:border-muted/30"
                            }`}
                          >
                            <CategoryIcon kind={beautyKind(srv.category, srv.name)} size={52} />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-bold text-ink">{srv.name}</div>
                              {srv.description && (
                                <p className="text-xs text-muted mt-0.5 line-clamp-1">{srv.description}</p>
                              )}
                              <div className="text-xs text-muted mt-1 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5" aria-hidden />
                                {formatDuration(srv.durationMinutes)}
                                <span aria-hidden>·</span>
                                <span className="font-bold text-ink">{formatPrice(srv.price)}</span>
                              </div>
                            </div>
                            <span
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active ? "border-transparent text-white salon-accent-fill" : "border-line"
                              }`}
                              style={active ? { ...accentVar, backgroundColor: accent } : undefined}
                              aria-hidden
                            >
                              {active && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* STEP 2: Eligible Specialists ONLY */}
            {step === 2 && selectedService && (
              <section className="bg-surface rounded-xl p-4 sm:p-5 border border-line space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-ink">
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
                          : "border-line hover:border-muted/40"
                      }`}
                    >
                      <div className="w-12 h-12 rounded-2xl bg-blush flex items-center justify-center shrink-0">
                        <Icon3D name="busts-in-silhouette" size={30} />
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
                              : "border-line hover:border-muted/40"
                          }`}
                        >
                          <div className="w-11 h-11 rounded-xl bg-blush border border-line text-brand font-bold flex items-center justify-center shrink-0">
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
              <section className="bg-surface rounded-xl p-4 sm:p-5 border border-line space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-ink">انتخاب روز و ساعت</h2>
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
                            ? "text-white"
                            : "border-line hover:border-muted/40 bg-canvas/60 text-ink"
                        }`}
                      >
                        <div className={`text-[10px] ${active ? "text-white/85" : "text-faint"}`}>
                          {d.weekday}
                        </div>
                        <div className="text-sm font-bold mt-0.5">{d.dayNumber}</div>
                        <div className={`text-[10px] ${active ? "text-white/85" : "text-muted"}`}>
                          {d.monthLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-4">
                  {[
                    { key: "morning", label: "صبح", icon: "sunrise" as const, list: groupedSlots.morning },
                    { key: "afternoon", label: "بعدازظهر", icon: "sun" as const, list: groupedSlots.afternoon },
                    { key: "evening", label: "عصر", icon: "sunset" as const, list: groupedSlots.evening },
                  ].map((group) => {
                    if (group.list.length === 0) return null;
                    return (
                      <div key={group.key} className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                          <Icon3D name={group.icon} size={20} />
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
                                    ? "bg-canvas text-faint/50 border-line/70 line-through cursor-not-allowed"
                                    : active
                                    ? "text-white cursor-pointer"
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
              <section className="bg-surface rounded-xl p-4 sm:p-5 border border-line space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-ink">تایید نهایی نوبت</h2>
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
                    <div className="font-bold text-brand mt-0.5">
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
                    className="w-full py-3.5 rounded-2xl text-white text-sm font-bold cursor-pointer disabled:opacity-60 hover:opacity-95 transition"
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
        <div className="fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-ink truncate">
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
              className="h-11 px-5 rounded-xl text-white text-sm font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 hover:opacity-95 transition"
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
