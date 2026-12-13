"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Calendar,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  QrCode,
  Scissors,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  Appointment,
  AppointmentStatus,
  CustomerRecord,
  PortfolioItem,
  Salon,
  Service,
  Staff,
} from "@/lib/types";
import { getBackend, getOutbox, errorMessage, type Backend } from "@/lib/backend";
import { OP_FAILED_EVENT } from "@/lib/backend/outbox";
import { useLiveReload } from "@/lib/useLiveReload";
import { salonPublicHref, salonShareUrl } from "@/lib/paths";
import { downloadJson } from "@/lib/download";
import { blobToDataUrl, compressImage } from "@/lib/image";
import {
  PERSIAN_WEEKDAYS,
  STATUS_META,
  formatDuration,
  formatPersianDate,
  formatPrice,
  toEnglishDigits,
  toPersianDigits,
} from "@/lib/format";
import {
  RetentionDueItem,
  buildDaySlotsForService,
  computeRetentionDueList,
  getEligibleStaffForService,
  getMonthlyBookingCount,
} from "@/lib/scheduling";
import { SalonLogo } from "@/components/shared/SalonLogo";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ToastRegion, useToasts } from "@/components/shared/ToastRegion";
import { LockedExtensionCard } from "./LockedExtensionCard";
import { QrPosterCard } from "./QrPosterCard";
import { SalonBrandingSettings } from "./SalonBrandingSettings";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { jalaliMonthKey } from "@/lib/jalali";
import { JalaliDatePicker } from "@/components/shared/JalaliDatePicker";

type Tab =
  | "notebook"
  | "services"
  | "staff"
  | "customers"
  | "retention"
  | "portfolio"
  | "qr"
  | "settings";

interface SalonNotebookAdminProps {
  slug: string;
  isDemo?: boolean;
  /** Demo page passes its own throwaway local backend. */
  backend?: Backend;
  /** The platform owner viewing a salon's panel (shows a link back to the super admin console). */
  viewerIsSuperAdmin?: boolean;
}

export function SalonNotebookAdmin({ slug, isDemo = false, backend: backendProp, viewerIsSuperAdmin = false }: SalonNotebookAdminProps) {
  const backend = useMemo(() => backendProp ?? getBackend(), [backendProp]);
  const outbox = useMemo(() => getOutbox(), []);
  const [tab, setTab] = useState<Tab>("notebook");
  const [salon, setSalon] = useState<Salon | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [todayIso] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const bookingUrl = useMemo(() => salonShareUrl(slug), [slug]);
  const [pendingDelete, setPendingDelete] = useState<{
    type: "service" | "staff" | "portfolio";
    id: string;
    label: string;
  } | null>(null);
  const { toasts, pushToast, dismissToast } = useToasts();

  // Notebook Filters & Quick Add
  const [aptSearch, setAptSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AppointmentStatus>("all");
  const [onlyToday, setOnlyToday] = useState(false);
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [nbName, setNbName] = useState("");
  const [nbPhone, setNbPhone] = useState("");
  const [nbServiceId, setNbServiceId] = useState("");
  const [nbStaffId, setNbStaffId] = useState("any");
  const [nbDate, setNbDate] = useState(todayIso);
  const [nbTime, setNbTime] = useState("");
  const [nbNotes, setNbNotes] = useState("");
  const [nbError, setNbError] = useState("");

  // Service Form
  const [srvName, setSrvName] = useState("");
  const [srvCat, setSrvCat] = useState("مو");
  const [srvDur, setSrvDur] = useState("60");
  const [srvPrice, setSrvPrice] = useState("");
  const [srvCycle, setSrvCycle] = useState("30");
  const [srvStaffIds, setSrvStaffIds] = useState<string[]>([]);

  // Staff Form
  const [stfName, setStfName] = useState("");
  const [stfSpec, setStfSpec] = useState("");
  const [stfStart, setStfStart] = useState("09:00");
  const [stfEnd, setStfEnd] = useState("19:00");
  const [stfDays, setStfDays] = useState<number[]>([6, 0, 1, 2, 3, 4]);
  const [stfError, setStfError] = useState("");

  // Customer Note Edit
  const [cusSearch, setCusSearch] = useState("");
  const [editingCusId, setEditingCusId] = useState<string | null>(null);
  const [cusNoteDraft, setCusNoteDraft] = useState("");

  // Portfolio Form
  const [prtTitle, setPrtTitle] = useState("");
  const [prtCat, setPrtCat] = useState("ناخن");
  const [prtImg, setPrtImg] = useState("");
  const [prtBlob, setPrtBlob] = useState<Blob | null>(null);
  const [copiedRetentionPhone, setCopiedRetentionPhone] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const data = await backend.getSalonDashboard(slug);
      if (!data) {
        setLoadError("سالنی با این آدرس پیدا نشد.");
        return;
      }
      setLoadError("");
      setSalon(data.salon);
      setServices(data.services);
      setStaff(data.staff);
      setAppointments(data.appointments);
      setCustomers(data.customers);
      setPortfolio(data.portfolio);
      if (data.services.length > 0) {
        setNbServiceId((prev) => prev || data.services[0].id);
      }
      if (data.staff.length > 0) {
        setSrvStaffIds((prev) => (prev.length > 0 ? prev : [data.staff[0].id]));
      }
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [backend, slug]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live updates: a booking made online shows up here without refreshing.
  const salonId = salon?.id ?? null;
  useLiveReload(backend, ["appointments", "catalog", "salons"], salonId, loadAll);

  // Offline queue: send waiting changes when the connection returns.
  useEffect(() => {
    if (backend.mode !== "supabase") return;
    const flush = () => {
      void outbox.flush(backend).then((r) => {
        if (r.sent > 0) {
          pushToast(`${toPersianDigits(r.sent)} تغییرِ ذخیره‌شده‌ی آفلاین ارسال شد`);
          void loadAll();
        }
      });
    };
    const onFailed = (e: Event) => {
      pushToast(String((e as CustomEvent).detail), "error");
      void loadAll();
    };
    flush();
    window.addEventListener("online", flush);
    window.addEventListener(OP_FAILED_EVENT, onFailed);
    const timer = window.setInterval(flush, 30_000);
    return () => {
      window.removeEventListener("online", flush);
      window.removeEventListener(OP_FAILED_EVENT, onFailed);
      window.clearInterval(timer);
    };
  }, [backend, outbox, loadAll, pushToast]);

  const usage = useMemo(() => {
    const monthKey = jalaliMonthKey(todayIso); // ماه شمسی جاری
    return {
      usedThisMonth: salon ? getMonthlyBookingCount(salon.id, appointments, monthKey) : 0,
      maxMonthlyBookings: salon?.quota.maxMonthlyBookings ?? 0,
      staffCount: staff.filter((s) => s.active).length,
      maxStaff: salon?.quota.maxStaff ?? 0,
    };
  }, [salon, appointments, staff, todayIso]);

  const retentionDue = useMemo<RetentionDueItem[]>(() => {
    if (!salon?.extensions.smart_retention) return [];
    return computeRetentionDueList({ salonId: salon.id, appointments, services });
  }, [salon, appointments, services]);

  const selectedNbService = useMemo(
    () => services.find((s) => s.id === nbServiceId) || null,
    [services, nbServiceId]
  );

  const eligibleNbStaff = useMemo(() => {
    if (!selectedNbService) return [];
    return getEligibleStaffForService(selectedNbService, staff);
  }, [selectedNbService, staff]);

  const availableNbSlots = useMemo(() => {
    if (!salon || !selectedNbService || !nbDate) return [];
    return buildDaySlotsForService({
      salon,
      service: selectedNbService,
      date: nbDate,
      staffId: nbStaffId,
      staffList: staff,
      appointments,
      services,
    }).filter((s) => s.available);
  }, [salon, selectedNbService, nbDate, nbStaffId, staff, appointments, services]);

  const notebookStats = useMemo(() => {
    const todayApts = appointments.filter(
      (a) => a.date === todayIso && a.status !== "cancelled"
    ).length;
    const pendingApts = appointments.filter((a) => a.status === "pending").length;
    const activeRevenue = appointments
      .filter((a) => a.status === "confirmed" || a.status === "completed")
      .reduce((sum, a) => sum + (a.priceSnapshot || 0), 0);
    return { todayApts, pendingApts, activeRevenue };
  }, [appointments, todayIso]);

  const filteredAppointments = useMemo(() => {
    const q = toEnglishDigits(aptSearch).trim().toLowerCase();
    // ترتیب: اول امروز و نوبت‌های آینده (نزدیک‌ترین بالا)، بعد نوبت‌های گذشته (تازه‌ترین بالا)
    const key = (a: Appointment) => `${a.date} ${a.time}`;
    const upcoming = appointments.filter((a) => a.date >= todayIso).sort((x, y) => key(x).localeCompare(key(y)));
    const past = appointments.filter((a) => a.date < todayIso).sort((x, y) => key(y).localeCompare(key(x)));
    return [...upcoming, ...past].filter((a) => {
      if (onlyToday && a.date !== todayIso) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.customerName.toLowerCase().includes(q) ||
        a.customerPhone.includes(q) ||
        a.trackingCode.toLowerCase().includes(q)
      );
    });
  }, [appointments, onlyToday, todayIso, statusFilter, aptSearch]);

  const filteredCustomers = useMemo(() => {
    const q = toEnglishDigits(cusSearch).trim().toLowerCase();
    return customers.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customers, cusSearch]);

  /** Runs an action, shows a clear Persian error if it fails, and refreshes the data. */
  async function act(fn: () => Promise<void>, success?: string): Promise<boolean> {
    if (busyAction) return false;
    setBusyAction(true);
    try {
      await fn();
      if (success) pushToast(success);
      await loadAll();
      return true;
    } catch (err) {
      pushToast(errorMessage(err), "error");
      return false;
    } finally {
      setBusyAction(false);
    }
  }

  async function addNotebookAppointment(e: React.FormEvent) {
    e.preventDefault();
    setNbError("");
    if (!nbTime) {
      setNbError("لطفاً یک ساعت آزاد انتخاب کنید.");
      return;
    }
    setBusyAction(true);
    try {
      const result = await outbox.runOrQueue(backend, {
        kind: "bookNotebook",
        slug,
        input: {
          customerName: nbName,
          customerPhone: nbPhone,
          serviceId: nbServiceId,
          staffId: nbStaffId,
          date: nbDate,
          time: nbTime,
          notes: nbNotes,
          source: "notebook",
        },
      });
      setNbName("");
      setNbPhone("");
      setNbTime("");
      setNbNotes("");
      setShowAddBooking(false);
      if (result === "queued") {
        pushToast("اینترنت قطع است؛ نوبت ذخیره شد و با وصل شدن اینترنت خودکار ثبت می‌شود", "info");
      } else {
        pushToast("نوبت با موفقیت در دفتر ثبت شد");
        await loadAll();
      }
    } catch (err) {
      setNbError(errorMessage(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function updateAptStatus(id: string, status: AppointmentStatus) {
    if (!salon) return;
    const previous = appointments;
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    try {
      const result = await outbox.runOrQueue(backend, {
        kind: "setAppointmentStatus",
        salonId: salon.id,
        appointmentId: id,
        status,
      });
      pushToast(
        result === "queued"
          ? `آفلاین ذخیره شد؛ «${STATUS_META[status].label}» بعداً ارسال می‌شود`
          : `وضعیت نوبت به «${STATUS_META[status].label}» تغییر کرد`,
        result === "queued" ? "info" : "success"
      );
    } catch (err) {
      setAppointments(previous);
      pushToast(errorMessage(err), "error");
    }
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    if (!salon || !srvName.trim() || !srvPrice) return;
    const name = srvName;
    const ok = await act(
      () =>
        backend
          .createService(salon.id, {
            name: srvName,
            category: srvCat,
            durationMinutes: Number(toEnglishDigits(srvDur)),
            price: Number(toEnglishDigits(srvPrice).replace(/[,٬\s]/g, "")),
            staffIds: srvStaffIds,
            repeatCycleDays: Number(toEnglishDigits(srvCycle)) || undefined,
          })
          .then(() => undefined),
      `خدمت «${name}» اضافه شد`
    );
    if (ok) {
      setSrvName("");
      setSrvPrice("");
    }
  }

  async function toggleServiceActive(s: Service) {
    if (!salon) return;
    await act(
      () => backend.updateService(salon.id, s.id, { active: !s.active }),
      `خدمت «${s.name}» ${!s.active ? "فعال" : "غیرفعال"} شد`
    );
  }

  async function deleteService(id: string) {
    if (!salon) return;
    setPendingDelete(null);
    await act(() => backend.deleteService(salon.id, id), "خدمت حذف شد");
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!salon) return;
    setStfError("");
    const name = stfName;
    setBusyAction(true);
    try {
      await backend.createStaff(salon.id, {
        name: stfName,
        specialty: stfSpec,
        schedule: { workDays: stfDays, startTime: stfStart, endTime: stfEnd },
      });
      pushToast(`متخصص «${name}» اضافه شد`);
      setStfName("");
      setStfSpec("");
      await loadAll();
    } catch (err) {
      setStfError(errorMessage(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function toggleStaffActive(st: Staff) {
    if (!salon) return;
    await act(() => backend.updateStaff(salon.id, st.id, { active: !st.active }), `وضعیت ${st.name} تغییر کرد`);
  }

  async function deleteStaff(id: string) {
    if (!salon) return;
    setPendingDelete(null);
    await act(() => backend.deleteStaff(salon.id, id), "متخصص حذف شد");
  }

  async function saveCustomerNote(id: string) {
    if (!salon) return;
    try {
      const result = await outbox.runOrQueue(backend, {
        kind: "updateCustomerNote",
        salonId: salon.id,
        customerId: id,
        notes: cusNoteDraft,
      });
      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, notes: cusNoteDraft } : c)));
      setEditingCusId(null);
      pushToast(result === "queued" ? "یادداشت آفلاین ذخیره شد و بعداً ارسال می‌شود" : "یادداشت مشتری ذخیره شد", result === "queued" ? "info" : "success");
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function addPortfolioItem(e: React.FormEvent) {
    e.preventDefault();
    if (!salon) return;
    if (!prtTitle.trim() || !prtBlob) {
      pushToast("عنوان و عکس نمونه‌کار را وارد کنید", "error");
      return;
    }
    const ok = await act(
      () => backend.addPortfolioItem(salon.id, { title: prtTitle, category: prtCat, image: prtBlob }).then(() => undefined),
      "نمونه کار در گالری ثبت شد"
    );
    if (ok) {
      setPrtTitle("");
      setPrtImg("");
      setPrtBlob(null);
    }
  }

  async function deletePortfolioItem(id: string) {
    if (!salon) return;
    setPendingDelete(null);
    await act(() => backend.deletePortfolioItem(salon.id, id), "نمونه کار حذف شد");
  }

  async function handlePortfolioFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const small = await compressImage(file);
      setPrtBlob(small);
      setPrtImg(await blobToDataUrl(small));
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  function buildRetentionMessage(item: RetentionDueItem) {
    return `سلام ${item.customerName} عزیز 🌿\nاز آخرین مراجعه شما برای «${item.serviceName}» در ${salon?.name} حدود ${toPersianDigits(
      item.cycleDays
    )} روز گذشته است.\nاگر برای ترمیم وقت می‌خواهید، با ۱۰٪ تخفیف ویژه مشتریان وفادار می‌توانید نوبت جدید خود را رزرو کنید:\n${
      salon?.extensions.online_booking ? bookingUrl : salon?.phone || ""
    }`;
  }

  async function logout() {
    await backend.signOut();
    window.location.reload();
  }

  async function downloadBackup() {
    try {
      const data = await backend.exportBackup();
      downloadJson(data, `salonyar-${slug}-backup-${todayIso}.json`);
      pushToast("فایل پشتیبان دانلود شد");
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  if (loadError && !salon) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <p className="text-base font-bold text-ink">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadAll();
          }}
          className="px-5 py-3 rounded-2xl bg-brand-fill text-white text-sm font-bold cursor-pointer"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }

  if (loading || !salon) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <span className="text-xs text-faint">در حال بارگذاری دفتر سالن...</span>
      </div>
    );
  }

  const accent = salon.branding.accentColor || "#18181B";
  const maxBookings = usage.maxMonthlyBookings;
  const quotaPct =
    maxBookings > 0 ? Math.min(100, Math.round((usage.usedThisMonth / maxBookings) * 100)) : 0;
  const quotaReached = maxBookings > 0 && usage.usedThisMonth >= maxBookings;

  return (
    <div className="min-h-dvh bg-canvas pb-16">
      {/* Minimalist Branded Header */}
      <header className="bg-surface border-b border-line no-print">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SalonLogo
              name={salon.name}
              logoUrl={salon.branding.logoUrl}
              accentColor={accent}
              size="md"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-ink">{salon.name}</h1>
                <span className="hidden sm:inline text-[10px] font-bold px-2 py-0.5 rounded-full bg-blush text-muted">
                  دفتر نوبت دیجیتال
                </span>
              </div>
              <p className="text-[11px] text-muted mt-0.5">
                مصرف سرور این ماه:{" "}
                <strong className={quotaReached ? "text-rose-600" : "text-ink"}>
                  {toPersianDigits(usage.usedThisMonth)} از{" "}
                  {maxBookings === 0 ? "نامحدود" : toPersianDigits(maxBookings)}
                </strong>{" "}
                نوبت
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {salon.extensions.online_booking && (
              <Link
                href={salonPublicHref(salon.slug)}
                className="flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl border border-line hover:bg-mist text-ink-2 transition"
              >
                <span className="hidden sm:inline">صفحه رزرو مشتری</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
            {isDemo ? (
              <>
                <Link
                  href="/plans"
                  className="flex items-center gap-1 text-xs font-bold px-3.5 py-2 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white transition"
                >
                  <span>خرید و ساخت سالن</span>
                </Link>
                <Link
                  href="/"
                  className="flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl bg-blush hover:bg-blush-strong text-ink-2 transition"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>بازگشت</span>
                </Link>
              </>
            ) : (
              <>
                {viewerIsSuperAdmin && (
                  <Link
                    href="/super-admin/"
                    className="flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl bg-blush hover:bg-blush-strong text-ink-2 transition"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">سیستم مادر</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={downloadBackup}
                  className="p-2 rounded-xl border border-line text-muted hover:text-ink cursor-pointer"
                  title="دانلود فایل پشتیبان اطلاعات سالن"
                  aria-label="دانلود فایل پشتیبان"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="p-2 rounded-xl border border-line text-muted hover:text-ink cursor-pointer"
                  title="خروج"
                  aria-label="خروج"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 mt-5 space-y-5">
        {isDemo && (
          <div className="bg-gradient-to-l from-[#2D111C] to-[#5D1D33] text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print shadow-[0_10px_30px_-12px_rgba(45,17,28,0.4)]">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-[#F3E6D8]">
                حالت پیش‌نمایش و دموی تعاملی دفتر نوبت سالن
              </div>
              <p className="text-[11px] text-[#E6D5DA]">
                همه‌ی بخش‌ها کار می‌کنند و می‌توانید نوبت، خدمت و متخصص اضافه کنید؛ این اطلاعات
                آزمایشی است و با بستن صفحه پاک می‌شود.
              </p>
            </div>
            <Link
              href="/plans"
              className="px-4 py-2 rounded-xl bg-cream hover:bg-surface text-ink text-xs font-extrabold shrink-0 text-center transition"
            >
              انتخاب پلن و فعال‌سازی واقعی
            </Link>
          </div>
        )}
        {/* Quota Alert Bar */}
        {maxBookings > 0 && (
          <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-3.5 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink-2">
                  سهمیه سرور ماهانه ({toPersianDigits(quotaPct)}٪ مصرف شده)
                </span>
                <span className="text-muted">
                  {toPersianDigits(usage.usedThisMonth)} / {toPersianDigits(maxBookings)} نوبت
                </span>
              </div>
              <div className="h-1.5 bg-blush rounded-full overflow-hidden">
                <div
                  style={{ width: `${quotaPct}%`, backgroundColor: quotaReached ? "#E11D48" : accent }}
                  className="h-full rounded-full transition-all"
                />
              </div>
            </div>
            {quotaReached && (
              <Link
                href="/plans/"
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0 text-center"
              >
                سقف تکمیل شد — ارتقای سهمیه
              </Link>
            )}
          </div>
        )}

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="بخش‌های مدیریت سالن"
          className="flex sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1 no-print"
        >
          {(
            [
              { id: "notebook", label: "دفتر نوبت", icon: BookOpen, locked: false },
              { id: "services", label: "خدمات", icon: Scissors, locked: false },
              { id: "staff", label: "متخصصین و شیفت", icon: Users, locked: false },
              {
                id: "customers",
                label: "بانک مشتریان",
                icon: Database,
                locked: !salon.extensions.customer_directory,
              },
              {
                id: "retention",
                label: "یادآوری ترمیم",
                icon: BellRing,
                locked: !salon.extensions.smart_retention,
                badge: salon.extensions.smart_retention ? retentionDue.length : 0,
              },
              {
                id: "portfolio",
                label: "گالری نمونه کار",
                icon: ImageIcon,
                locked: !salon.extensions.portfolio,
              },
              {
                id: "qr",
                label: "لینک و QR کد",
                icon: QrCode,
                locked: !salon.extensions.online_booking,
              },
              { id: "settings", label: "برندینگ و تنظیمات", icon: Settings, locked: false },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                  active
                    ? "text-white shadow-xs"
                    : "bg-surface text-muted border-line hover:border-[#C69C6D]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.locked && <Lock className="w-3 h-3 opacity-60" />}
                {"badge" in item && item.badge ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      active ? "bg-surface text-ink" : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {toPersianDigits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* 1. NOTEBOOK TAB */}
        {tab === "notebook" && <ErrorBoundary area="دفتر نوبت">{(
          <div className="space-y-4">
            {/* Compact Operational Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-3.5 border border-line">
                <div className="text-[11px] text-muted">نوبت‌های امروز</div>
                <div className="text-lg font-black text-ink mt-0.5">
                  {toPersianDigits(notebookStats.todayApts)}
                </div>
              </div>
              <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-3.5 border border-line">
                <div className="text-[11px] text-muted">در انتظار تایید</div>
                <div className="text-lg font-black text-amber-700 mt-0.5">
                  {toPersianDigits(notebookStats.pendingApts)}
                </div>
              </div>
              <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-3.5 border border-line">
                <div className="text-[11px] text-muted">ارزش نوبت‌های فعال</div>
                <div className="text-sm sm:text-base font-black text-emerald-700 mt-1 leading-tight">
                  {formatPrice(notebookStats.activeRevenue)}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-faint absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={aptSearch}
                  onChange={(e) => setAptSearch(e.target.value)}
                  placeholder="جستجو نام، موبایل یا کد پیگیری..."
                  className="w-full pr-10 pl-3.5 py-2.5 rounded-2xl border border-line bg-surface text-xs focus:outline-none focus:border-brand"
                />
              </div>

              <button
                type="button"
                disabled={quotaReached}
                onClick={() => setShowAddBooking((v) => !v)}
                style={{ backgroundColor: accent }}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {showAddBooking ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{showAddBooking ? "بستن فرم" : "ثبت نوبت در دفتر (تلفنی / حضوری)"}</span>
              </button>
            </div>

            {/* Notebook Quick Add Form */}
            {showAddBooking && (
              <form
                onSubmit={addNotebookAppointment}
                className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 border border-line shadow-xs space-y-4"
              >
                <div className="text-sm font-extrabold text-ink">
                  ثبت نوبت جدید در دفتر سالن
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="nb-825" className="block text-[11px] font-bold text-muted mb-1">
                      نام مشتری *
                    </label>
                    <input id="nb-825"
                      type="text"
                      required
                      value={nbName}
                      onChange={(e) => setNbName(e.target.value)}
                      placeholder="مثلاً: سحر محمدی"
                      className="w-full px-3 py-2.5 rounded-xl border border-line text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="nb-838" className="block text-[11px] font-bold text-muted mb-1">
                      شماره موبایل *
                    </label>
                    <input id="nb-838"
                      type="tel"
                      required
                      dir="ltr"
                      value={nbPhone}
                      onChange={(e) => setNbPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full px-3 py-2.5 rounded-xl border border-line text-xs text-right"
                    />
                  </div>
                  <div>
                    <label htmlFor="nb-852" className="block text-[11px] font-bold text-muted mb-1">
                      انتخاب خدمت *
                    </label>
                    <select id="nb-852"
                      value={nbServiceId}
                      onChange={(e) => {
                        setNbServiceId(e.target.value);
                        setNbStaffId("any");
                        setNbTime("");
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-surface"
                    >
                      {services
                        .filter((s) => s.active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({formatDuration(s.durationMinutes)})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="nb-875" className="block text-[11px] font-bold text-muted mb-1">
                      متخصص (فقط متخصصین این خدمت)
                    </label>
                    <select id="nb-875"
                      value={nbStaffId}
                      onChange={(e) => {
                        setNbStaffId(e.target.value);
                        setNbTime("");
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-surface"
                    >
                      <option value="any">اولین متخصص آزاد</option>
                      {eligibleNbStaff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <JalaliDatePicker
                    label="تاریخ"
                    required
                    min={todayIso}
                    value={nbDate}
                    onChange={(iso) => {
                      setNbDate(iso);
                      setNbTime("");
                    }}
                  />

                  <div>
                    <label htmlFor="nb-907" className="block text-[11px] font-bold text-muted mb-1">
                      ساعت آزاد *
                    </label>
                    <select id="nb-907"
                      required
                      value={nbTime}
                      onChange={(e) => setNbTime(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-surface"
                    >
                      <option value="">انتخاب ساعت...</option>
                      {availableNbSlots.map((slot) => (
                        <option key={slot.time} value={slot.time}>
                          {toPersianDigits(slot.time)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  value={nbNotes}
                  onChange={(e) => setNbNotes(e.target.value)}
                  placeholder="یادداشت (اختیاری)..."
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs"
                />

                {nbError && (
                  <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{nbError}</div>
                )}

                <button
                  type="submit"
                  style={{ backgroundColor: accent }}
                  className="px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
                >
                  ثبت قطعی در دفتر
                </button>
              </form>
            )}

            {/* Status & Date Filter */}
            <div className="flex flex-wrap items-center gap-2 pb-1">
              <button
                type="button"
                onClick={() => setOnlyToday((v) => !v)}
                style={onlyToday ? { backgroundColor: accent, borderColor: accent } : undefined}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  onlyToday
                    ? "text-white"
                    : "bg-surface text-ink-2 border-line hover:border-[#C69C6D]"
                }`}
              >
                فقط امروز
              </button>
              <span className="h-4 w-px bg-line mx-0.5" />
              {(
                [
                  { id: "all", label: "همه" },
                  { id: "pending", label: "در انتظار" },
                  { id: "confirmed", label: "تایید شده" },
                  { id: "completed", label: "انجام شد" },
                  { id: "cancelled", label: "لغو شده" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    statusFilter === pill.id
                      ? "bg-[#2D111C] text-[#F3E6D8]"
                      : "bg-surface text-muted border border-line hover:border-[#C69C6D]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Appointments List */}
            {filteredAppointments.length === 0 ? (
              <div className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-10 text-center text-faint text-xs border border-line">
                نوبتی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredAppointments.map((apt, i) => {
                  const srv = services.find((s) => s.id === apt.serviceId);
                  const stf = staff.find((s) => s.id === apt.staffId);
                  const meta = STATUS_META[apt.status];
                  const firstPast = apt.date < todayIso && (i === 0 || filteredAppointments[i - 1].date >= todayIso);
                  return (
                    <Fragment key={apt.id}>
                    {firstPast && (
                      <h3 className="text-xs font-bold text-faint pt-3 pb-1 px-1">نوبت‌های گذشته</h3>
                    )}
                    <div
                      className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm text-ink">
                            {apt.customerName}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold ${meta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blush text-muted">
                            {apt.source === "online" ? "رزرو آنلاین" : "دفتر سالن"}
                          </span>
                          <span
                            dir="ltr"
                            className="text-[10px] font-mono text-faint"
                          >
                            {apt.trackingCode}
                          </span>
                        </div>

                        <div className="text-xs text-muted flex flex-wrap gap-x-3 gap-y-1">
                          <span dir="ltr">{apt.customerPhone}</span>
                          <span>•</span>
                          <span>
                            <strong className="text-ink-2">{srv?.name || "-"}</strong>
                          </span>
                          <span>•</span>
                          <span>متخصص: {stf?.name || "-"}</span>
                        </div>

                        <div className="text-xs font-bold text-ink">
                          {formatPersianDate(apt.date)} • ساعت {toPersianDigits(apt.time)} •{" "}
                          {formatPrice(apt.priceSnapshot)}
                        </div>

                        {apt.notes && (
                          <div className="text-[11px] text-muted bg-mist px-2.5 py-1 rounded-lg">
                            {apt.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {apt.status !== "confirmed" && (
                          <button
                            type="button"
                            onClick={() => updateAptStatus(apt.id, "confirmed")}
                            className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                          >
                            تایید
                          </button>
                        )}
                        {apt.status !== "completed" && (
                          <button
                            type="button"
                            onClick={() => updateAptStatus(apt.id, "completed")}
                            className="px-3 py-1.5 rounded-xl bg-blush hover:bg-blush-strong text-ink-2 text-xs font-bold cursor-pointer"
                          >
                            انجام شد
                          </button>
                        )}
                        {apt.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => updateAptStatus(apt.id, "cancelled")}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            لغو
                          </button>
                        )}
                      </div>
                    </div>
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        )}</ErrorBoundary>}

        {/* 2. SERVICES TAB */}
        {tab === "services" && <ErrorBoundary area="خدمات">{(
          <div className="space-y-5">
            <form
              onSubmit={addService}
              className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 sm:p-6 border border-line space-y-5"
            >
              <div>
                <h3 className="font-extrabold text-sm text-ink">
                  افزودن خدمت جدید
                </h3>
                <p className="text-[11px] text-muted mt-0.5">
                  مشخصات خدمت را وارد کنید و تعیین کنید کدام متخصصین این خدمت را انجام می‌دهند.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label htmlFor="nb-1102" className="block text-[11px] font-bold text-muted mb-1.5">
                    نام خدمت *
                  </label>
                  <input id="nb-1102"
                    type="text"
                    required
                    placeholder="مثلاً: کاشت ژل ناخن"
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label htmlFor="nb-1116" className="block text-[11px] font-bold text-muted mb-1.5">
                    دسته‌بندی *
                  </label>
                  <select id="nb-1116"
                    value={srvCat}
                    onChange={(e) => setSrvCat(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  >
                    <option value="مو">مو</option>
                    <option value="ناخن">ناخن</option>
                    <option value="پوست">پوست و فیشیال</option>
                    <option value="میکاپ">میکاپ و شینیون</option>
                    <option value="ابرو و مژه">ابرو و مژه</option>
                    <option value="سایر">سایر خدمات</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="nb-1134" className="block text-[11px] font-bold text-muted mb-1.5">
                    مدت زمان انجام *
                  </label>
                  <select id="nb-1134"
                    value={srvDur}
                    onChange={(e) => setSrvDur(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  >
                    <option value="30">۳۰ دقیقه</option>
                    <option value="45">۴۵ دقیقه</option>
                    <option value="60">۱ ساعت (۶۰ دقیقه)</option>
                    <option value="75">۱ ساعت و ۱۵ دقیقه</option>
                    <option value="90">۱ ساعت و ۳۰ دقیقه</option>
                    <option value="120">۲ ساعت</option>
                    <option value="150">۲ ساعت و ۳۰ دقیقه</option>
                    <option value="180">۳ ساعت</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="nb-1154" className="block text-[11px] font-bold text-muted mb-1.5">
                    قیمت (تومان) *
                  </label>
                  <input id="nb-1154"
                    type="number"
                    required
                    min={0}
                    placeholder="مثلاً: 450000"
                    value={srvPrice}
                    onChange={(e) => setSrvPrice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                <div className="lg:col-span-2 bg-mist rounded-2xl p-4 border border-line space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-ink-2">
                      متخصصین مجاز برای این خدمت
                    </p>
                    <span className="text-[11px] text-muted">
                      هنگام رزرو، فقط این افراد نمایش داده می‌شوند
                    </span>
                  </div>
                  {staff.length === 0 ? (
                    <p className="text-xs text-faint">ابتدا از تب «متخصصین و شیفت» پرسنل اضافه کنید.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {staff.map((st) => {
                        const checked = srvStaffIds.includes(st.id);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              setSrvStaffIds((prev) =>
                                checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                              )
                            }
                            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                              checked
                                ? "bg-brand-fill text-white border-brand"
                                : "bg-surface text-muted border-line hover:border-[#C69C6D]"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] border ${
                                checked
                                  ? "bg-surface text-ink border-white"
                                  : "border-line text-transparent"
                              }`}
                            >
                              ✓
                            </span>
                            <span>{st.name}</span>
                            <span
                              className={`text-[10px] font-normal ${
                                checked ? "text-[#E6D5DA]" : "text-faint"
                              }`}
                            >
                              ({st.specialty})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-mist rounded-2xl p-4 border border-line space-y-2">
                  <label htmlFor="nb-1225" className="block text-xs font-bold text-ink-2">
                    دوره تکرار و ترمیم (اختیاری)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted shrink-0">هر</span>
                    <input id="nb-1225"
                      type="number"
                      min={0}
                      value={srvCycle}
                      onChange={(e) => setSrvCycle(e.target.value)}
                      placeholder="30"
                      className="w-24 px-3 py-2 rounded-xl border border-line bg-surface text-xs text-center font-bold"
                    />
                    <span className="text-xs text-muted shrink-0">روز یک‌بار</span>
                  </div>
                  <p className="text-[11px] text-faint leading-relaxed">
                    برای اکستنشن یادآوری ترمیم (مثلاً ۲۸ روز برای ناخن، ۴۵ روز برای رنگ ریشه).
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  style={{ backgroundColor: accent }}
                  className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer hover:opacity-95 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>ثبت و افزودن خدمت</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {services.map((s) => (
                <div
                  key={s.id}
                  className={`bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border space-y-2 ${
                    s.active ? "border-line" : "border-line opacity-60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-ink">{s.name}</div>
                      <div className="text-xs text-muted mt-0.5">
                        {s.category} • {formatDuration(s.durationMinutes)} •{" "}
                        <strong className="text-ink">{formatPrice(s.price)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleServiceActive(s)}
                        className="p-1.5 text-faint hover:text-ink cursor-pointer"
                      >
                        {s.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف ${s.name}`}
                        onClick={() =>
                          setPendingDelete({ type: "service", id: s.id, label: s.name })
                        }
                        className="p-1.5 text-faint hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.staffIds.map((sid) => {
                      const st = staff.find((x) => x.id === sid);
                      return st ? (
                        <span
                          key={sid}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blush text-ink-2"
                        >
                          {st.name}
                        </span>
                      ) : null;
                    })}
                    {s.repeatCycleDays ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                        چرخه ترمیم: هر {toPersianDigits(s.repeatCycleDays)} روز
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}</ErrorBoundary>}

        {/* 3. STAFF TAB */}
        {tab === "staff" && <ErrorBoundary area="متخصصین">{(
          <div className="space-y-5">
            <form
              onSubmit={addStaff}
              className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 border border-line space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-ink">
                  افزودن متخصص و برنامه کاری مجزا
                </h3>
                <span className="text-xs text-muted">
                  {toPersianDigits(usage.staffCount)} از{" "}
                  {usage.maxStaff === 0 ? "نامحدود" : toPersianDigits(usage.maxStaff)} متخصص
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label htmlFor="nb-1338" className="block text-[11px] font-bold text-muted mb-1.5">
                    نام و نام خانوادگی *
                  </label>
                  <input id="nb-1338"
                    type="text"
                    required
                    placeholder="مثلاً: شیما اکبری"
                    value={stfName}
                    onChange={(e) => setStfName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1351" className="block text-[11px] font-bold text-muted mb-1.5">
                    تخصص *
                  </label>
                  <input id="nb-1351"
                    type="text"
                    placeholder="مثلاً: ناخن‌کار حرفه‌ای"
                    value={stfSpec}
                    onChange={(e) => setStfSpec(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1363" className="block text-[11px] font-bold text-muted mb-1.5">
                    ساعت شروع حضور
                  </label>
                  <input id="nb-1363"
                    type="time"
                    value={stfStart}
                    onChange={(e) => setStfStart(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1374" className="block text-[11px] font-bold text-muted mb-1.5">
                    ساعت پایان حضور
                  </label>
                  <input id="nb-1374"
                    type="time"
                    value={stfEnd}
                    onChange={(e) => setStfEnd(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-canvas focus:bg-surface"
                  />
                </div>
              </div>

              <div>
                <p className="block text-[11px] font-bold text-muted mb-1.5">
                  روزهای حضور این متخصص:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PERSIAN_WEEKDAYS.map((wd) => {
                    const active = stfDays.includes(wd.day);
                    return (
                      <button
                        key={wd.day}
                        type="button"
                        onClick={() =>
                          setStfDays((prev) =>
                            active ? prev.filter((d) => d !== wd.day) : [...prev, wd.day]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          active
                            ? "bg-brand-fill text-white border-brand"
                            : "bg-mist text-muted border-line"
                        }`}
                      >
                        {wd.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {stfError && (
                <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{stfError}</div>
              )}

              <button
                type="submit"
                style={{ backgroundColor: accent }}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن متخصص</span>
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {staff.map((st) => (
                <div
                  key={st.id}
                  className={`bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border space-y-2.5 ${
                    st.active ? "border-line" : "border-line opacity-60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#2D111C] text-[#F3E6D8] font-extrabold flex items-center justify-center shrink-0">
                        {st.name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-bold text-sm text-ink">{st.name}</div>
                        <div className="text-xs text-muted">{st.specialty}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleStaffActive(st)}
                        className="p-1.5 text-faint hover:text-ink cursor-pointer"
                      >
                        {st.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف ${st.name}`}
                        onClick={() =>
                          setPendingDelete({ type: "staff", id: st.id, label: st.name })
                        }
                        className="p-1.5 text-faint hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-muted flex items-center gap-2 pt-1 border-t border-line">
                    <Calendar className="w-3.5 h-3.5 text-ink-2" />
                    <span>
                      ساعت {toPersianDigits(st.schedule.startTime)} تا{" "}
                      {toPersianDigits(st.schedule.endTime)} •{" "}
                      {PERSIAN_WEEKDAYS.filter((w) => st.schedule.workDays.includes(w.day))
                        .map((w) => w.label)
                        .join("، ")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}</ErrorBoundary>}

        {/* 4. CUSTOMER DIRECTORY EXTENSION */}
        {tab === "customers" && <ErrorBoundary area="بانک مشتریان">{
          (!salon.extensions.customer_directory ? (
            <LockedExtensionCard extensionKey="customer_directory" />
          ) : (
            <div className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-faint absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cusSearch}
                  onChange={(e) => setCusSearch(e.target.value)}
                  placeholder="جستجوی نام یا موبایل مشتری..."
                  className="w-full pr-10 pl-3.5 py-2.5 rounded-2xl border border-line bg-surface text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCustomers.map((cus) => {
                  const visits = appointments.filter(
                    (a) => a.customerPhone === cus.phone && a.status !== "cancelled"
                  );
                  const isEditing = editingCusId === cus.id;
                  return (
                    <div
                      key={cus.id}
                      className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line space-y-2.5"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-extrabold text-sm text-ink">{cus.name}</div>
                          <div className="text-xs text-muted" dir="ltr">
                            {cus.phone}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blush text-ink-2">
                          {toPersianDigits(visits.length)} مراجعه
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={cusNoteDraft}
                            onChange={(e) => setCusNoteDraft(e.target.value)}
                            placeholder="مثلاً: فرمول رنگ مو یا حساسیت..."
                            className="flex-1 px-2.5 py-1.5 rounded-xl border border-line text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => saveCustomerNote(cus.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#2D111C] text-[#F3E6D8] text-xs font-bold cursor-pointer"
                          >
                            ذخیره
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 bg-mist px-3 py-2 rounded-xl text-xs">
                          <span className="text-muted">
                            {cus.notes || "یادداشت تخصصی ثبت نشده است."}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCusId(cus.id);
                              setCusNoteDraft(cus.notes || "");
                            }}
                            className="text-ink font-bold shrink-0 cursor-pointer"
                          >
                            ویرایش
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}</ErrorBoundary>}

        {/* 5. SMART RETENTION EXTENSION */}
        {tab === "retention" && <ErrorBoundary area="یادآوری ترمیم">{
          (!salon.extensions.smart_retention ? (
            <LockedExtensionCard extensionKey="smart_retention" />
          ) : (
            <div className="space-y-4">
              <div className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 border border-line">
                <h3 className="text-sm font-extrabold text-ink">
                  مشتریان در آستانه ترمیم یا مراجعه مجدد
                </h3>
                <p className="text-xs text-muted mt-1">
                  بر اساس دوره تکرار هر خدمت (مثلاً ۲۸ روز برای ناخن یا ۴۵ روز برای رنگ مو)
                  محاسبه شده است.
                </p>
              </div>

              {retentionDue.length === 0 ? (
                <div className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-8 text-center text-xs text-faint border border-line">
                  در حال حاضر مشتری سررسیدشده‌ای برای یادآوری وجود ندارد.
                </div>
              ) : (
                <div className="space-y-3">
                  {retentionDue.map((item) => {
                    const msg = buildRetentionMessage(item);
                    const isOverdue = item.daysUntilDue < 0;
                    return (
                      <div
                        key={`${item.customerPhone}-${item.serviceId}`}
                        className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-ink">
                              {item.customerName}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                isOverdue
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : "bg-amber-50 text-amber-800 border border-amber-200"
                              }`}
                            >
                              {isOverdue
                                ? `${toPersianDigits(Math.abs(item.daysUntilDue))} روز گذشته از موعد`
                                : item.daysUntilDue === 0
                                ? "موعد ترمیم امروز"
                                : `${toPersianDigits(item.daysUntilDue)} روز تا موعد ترمیم`}
                            </span>
                          </div>
                          <div className="text-xs text-muted">
                            خدمت: <strong className="text-ink-2">{item.serviceName}</strong> •
                            آخرین مراجعه: {formatPersianDate(item.lastVisitDate)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg);
                              setCopiedRetentionPhone(item.customerPhone);
                              setTimeout(() => setCopiedRetentionPhone(null), 2000);
                            }}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-line hover:bg-mist text-xs font-bold text-ink-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>
                              {copiedRetentionPhone === item.customerPhone
                                ? "کپی شد"
                                : "کپی متن پیامک"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const intlPhone = item.customerPhone.replace(/^0/, "98");
                              window.open(
                                `https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`,
                                "_blank"
                              );
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>ارسال یادآوری واتساپ</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}</ErrorBoundary>}

        {/* 6. PORTFOLIO EXTENSION */}
        {tab === "portfolio" && <ErrorBoundary area="گالری">{
          (!salon.extensions.portfolio ? (
            <LockedExtensionCard extensionKey="portfolio" />
          ) : (
            <div className="space-y-5">
              <form
                onSubmit={addPortfolioItem}
                className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 border border-line space-y-3"
              >
                <h3 className="text-sm font-extrabold text-ink">افزودن نمونه کار جدید</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="عنوان نمونه کار"
                    value={prtTitle}
                    onChange={(e) => setPrtTitle(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-line text-xs"
                  />
                  <input
                    type="text"
                    placeholder="دسته‌بندی (ناخن، مو...)"
                    value={prtCat}
                    onChange={(e) => setPrtCat(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-line text-xs"
                  />
                  {prtImg ? (
                    <img
                      src={prtImg}
                      alt="پیش‌نمایش عکس انتخاب‌شده"
                      className="h-11 w-11 rounded-xl object-cover border border-line"
                    />
                  ) : (
                    <span className="px-3 py-2.5 rounded-xl border border-dashed border-line text-xs text-faint">
                      عکس را از دکمه‌ی پایین انتخاب کنید
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePortfolioFile}
                    className="text-xs text-muted file:ml-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blush file:text-ink-2 file:font-semibold cursor-pointer"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: accent }}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ثبت در گالری</span>
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {portfolio.map((item) => (
                  <div
                    key={item.id}
                    className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] overflow-hidden border border-line group"
                  >
                    <div className="aspect-[4/3] bg-blush overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs text-ink">{item.title}</div>
                        <div className="text-[11px] text-muted">{item.category}</div>
                      </div>
                      <button
                        type="button"
                        aria-label={`حذف ${item.title}`}
                        onClick={() =>
                          setPendingDelete({ type: "portfolio", id: item.id, label: item.title })
                        }
                        className="p-1.5 text-faint hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}</ErrorBoundary>}

        {/* 7. QR CODE & LINK EXTENSION */}
        {tab === "qr" && <ErrorBoundary area="لینک و QR">{
          (!salon.extensions.online_booking ? (
            <LockedExtensionCard extensionKey="online_booking" />
          ) : (
            <QrPosterCard salon={salon} bookingUrl={bookingUrl} />
          ))}</ErrorBoundary>}

        {/* 8. BRANDING & SETTINGS TAB */}
        {tab === "settings" && <ErrorBoundary area="تنظیمات">{(
          <SalonBrandingSettings
            salon={salon}
            backend={backend}
            canChangePassword={!viewerIsSuperAdmin && !isDemo}
            onUpdated={(updated) => setSalon(updated)}
          />
        )}</ErrorBoundary>}
      </main>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`حذف «${pendingDelete?.label || ""}»`}
        description="آیا از حذف این مورد مطمئن هستید؟ این عملیات قابل بازگشت نیست."
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.type === "service") deleteService(pendingDelete.id);
          else if (pendingDelete.type === "staff") deleteStaff(pendingDelete.id);
          else deletePortfolioItem(pendingDelete.id);
        }}
        onCancel={() => setPendingDelete(null)}
      />
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
