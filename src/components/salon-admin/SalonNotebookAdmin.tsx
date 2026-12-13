"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LogOut,
  MessageSquare,
  Phone,
  Plus,
  QrCode,
  Scissors,
  Search,
  Settings,
  Trash2,
  UserRound,
  Users,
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
  formatShortDate,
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
import { AppShell, type ShellNavItem } from "@/components/shared/AppShell";
import { Sheet } from "@/components/shared/Sheet";
import { DayCalendar, WeekStrip } from "./DayCalendar";
import { AppointmentSheet } from "./AppointmentSheet";
import { Icon3D } from "@/components/shared/Icon3D";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { BEAUTY_META, beautyKind } from "@/lib/beauty";

const BEAUTY_ICON = (text: string) => BEAUTY_META[beautyKind(text)].icon;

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
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [showSrvForm, setShowSrvForm] = useState(false);
  const [showStfForm, setShowStfForm] = useState(false);
  // وقتی مقدار دارد، فرم خدمت/متخصص در حالت «ویرایش» همان مورد است
  const [editSrvId, setEditSrvId] = useState<string | null>(null);
  const [editStfId, setEditStfId] = useState<string | null>(null);
  const [greeting] = useState(() => {
    const h = new Date().getHours();
    return h < 12 ? "صبح بخیر" : h < 17 ? "روز بخیر" : "عصر بخیر";
  });
  const [calView, setCalView] = useState<"day" | "list">("day");
  const [calDate, setCalDate] = useState(todayIso);
  const [openApt, setOpenApt] = useState<Appointment | null>(null);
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
  const [showPrtForm, setShowPrtForm] = useState(false);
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
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.customerName.toLowerCase().includes(q) ||
        a.customerPhone.includes(q) ||
        a.trackingCode.toLowerCase().includes(q)
      );
    });
  }, [appointments, todayIso, statusFilter, aptSearch]);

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

  function openNewService() {
    setEditSrvId(null);
    setSrvName("");
    setSrvPrice("");
    setSrvDur("60");
    setSrvCycle("30");
    setSrvStaffIds(staff.length > 0 ? [staff[0].id] : []);
    setShowSrvForm(true);
  }

  function openEditService(s: Service) {
    setEditSrvId(s.id);
    setSrvName(s.name);
    setSrvCat(s.category);
    setSrvDur(String(s.durationMinutes));
    setSrvPrice(String(s.price));
    setSrvCycle(s.repeatCycleDays ? String(s.repeatCycleDays) : "");
    setSrvStaffIds([...s.staffIds]);
    setShowSrvForm(true);
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    if (!salon || !srvName.trim() || !srvPrice) return;
    const name = srvName.trim();
    const input = {
      name,
      category: srvCat,
      durationMinutes: Number(toEnglishDigits(srvDur)),
      price: Number(toEnglishDigits(srvPrice).replace(/[,٬\s]/g, "")),
      staffIds: srvStaffIds,
      repeatCycleDays: Number(toEnglishDigits(srvCycle)) || undefined,
    };
    const editingId = editSrvId;
    const ok = await act(
      () =>
        editingId
          ? backend.updateService(salon.id, editingId, input)
          : backend.createService(salon.id, input).then(() => undefined),
      editingId ? `تغییرات «${name}» ذخیره شد` : `خدمت «${name}» اضافه شد`
    );
    if (ok) {
      setSrvName("");
      setSrvPrice("");
      setEditSrvId(null);
      setShowSrvForm(false);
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

  function openNewStaff() {
    setEditStfId(null);
    setStfName("");
    setStfSpec("");
    setStfStart("09:00");
    setStfEnd("19:00");
    setStfDays([6, 0, 1, 2, 3, 4]);
    setStfError("");
    setShowStfForm(true);
  }

  function openEditStaff(st: Staff) {
    setEditStfId(st.id);
    setStfName(st.name);
    setStfSpec(st.specialty || "");
    setStfStart(st.schedule.startTime);
    setStfEnd(st.schedule.endTime);
    setStfDays([...st.schedule.workDays]);
    setStfError("");
    setShowStfForm(true);
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!salon) return;
    setStfError("");
    const name = stfName.trim();
    if (stfDays.length === 0) {
      setStfError("حداقل یک روز کاری انتخاب کنید.");
      return;
    }
    if (stfEnd <= stfStart) {
      setStfError("ساعت پایان شیفت باید بعد از ساعت شروع باشد.");
      return;
    }
    setBusyAction(true);
    try {
      const input = {
        name,
        specialty: stfSpec,
        schedule: { workDays: stfDays, startTime: stfStart, endTime: stfEnd },
      };
      if (editStfId) await backend.updateStaff(salon.id, editStfId, input);
      else await backend.createStaff(salon.id, input);
      pushToast(editStfId ? `تغییرات «${name}» ذخیره شد` : `متخصص «${name}» اضافه شد`);
      setStfName("");
      setStfSpec("");
      setEditStfId(null);
      setShowStfForm(false);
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
      setShowPrtForm(false);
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

  const navItems: ShellNavItem[] = [
    { id: "notebook", label: "تقویم نوبت‌ها", short: "تقویم", icon: CalendarDays, emoji: "spiral-calendar" },
    { id: "customers", label: "مشتری‌ها", short: "مشتری", icon: Users, emoji: "busts-in-silhouette", locked: !salon.extensions.customer_directory },
    { id: "services", label: "خدمات", icon: Scissors, emoji: "nail-polish" },
    { id: "staff", label: "متخصص‌ها", short: "متخصص", icon: UserRound, emoji: "woman" },
    {
      id: "retention",
      label: "یادآوری ترمیم",
      icon: BellRing,
      emoji: "bell",
      locked: !salon.extensions.smart_retention,
      badge: salon.extensions.smart_retention ? retentionDue.length : 0,
    },
    { id: "portfolio", label: "نمونه‌کارها", icon: ImageIcon, emoji: "framed-picture", locked: !salon.extensions.portfolio },
    { id: "qr", label: "لینک و QR", icon: QrCode, emoji: "mobile-phone", locked: !salon.extensions.online_booking },
    { id: "settings", label: "تنظیمات", icon: Settings, emoji: "gear" },
  ];

  const dayApts = appointments.filter((a) => a.date === calDate && a.status !== "cancelled");
  const dayIncome = dayApts.reduce((s, a) => s + (a.priceSnapshot || 0), 0);
  const countsByDate: Record<string, number> = {};
  for (const a of appointments) {
    if (a.status !== "cancelled") countsByDate[a.date] = (countsByDate[a.date] ?? 0) + 1;
  }

  const brand = (
    <div className="flex items-center gap-2.5 min-w-0">
      <SalonLogo name={salon.name} logoUrl={salon.branding.logoUrl} accentColor={accent} size="sm" />
      <div className="min-w-0 hidden lg:block">
        <div className="text-sm font-bold text-ink truncate">{salon.name}</div>
        <div className="text-[11px] text-faint">دفتر نوبت سالن</div>
      </div>
    </div>
  );

  const iconBtn =
    "w-9 h-9 rounded-lg flex items-center justify-center text-ink-2 hover:bg-mist cursor-pointer transition";

  const headerActions = (
    <>
      <ThemeToggle tone="bare" />
      {salon.extensions.online_booking && (
        <Link href={salonPublicHref(salon.slug)} className={iconBtn} title="صفحه‌ی رزرو مشتری" aria-label="صفحه‌ی رزرو مشتری">
          <ExternalLink className="w-[18px] h-[18px]" />
        </Link>
      )}
      {viewerIsSuperAdmin && !isDemo && (
        <Link href="/super-admin/" className={iconBtn} title="سیستم مادر" aria-label="بازگشت به سیستم مادر">
          <ArrowRight className="w-[18px] h-[18px]" />
        </Link>
      )}
      {isDemo ? (
        <Link href="/" className={iconBtn} title="بازگشت" aria-label="بازگشت به صفحه‌ی اصلی">
          <ArrowRight className="w-[18px] h-[18px]" />
        </Link>
      ) : (
        <button type="button" onClick={logout} className={iconBtn} title="خروج" aria-label="خروج">
          <LogOut className="w-[18px] h-[18px]" />
        </button>
      )}
    </>
  );

  const footer = (
    <>
      {maxBookings > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">نوبت‌های این ماه</span>
            <span className={quotaReached ? "text-rose-700 font-bold" : "text-ink-2 font-semibold"}>
              {toPersianDigits(usage.usedThisMonth)} از {toPersianDigits(maxBookings)}
            </span>
          </div>
          <div className="h-1.5 bg-mist rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${quotaReached ? "bg-rose-600" : quotaPct >= 80 ? "bg-amber-500" : "bg-brand-fill"}`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          {quotaPct >= 80 && (
            <Link href="/plans/" className="block text-xs font-bold text-brand hover:underline">
              افزایش سهمیه
            </Link>
          )}
        </div>
      )}
      {!isDemo && (
        <button
          type="button"
          onClick={downloadBackup}
          className="w-full h-9 rounded-lg border border-line text-xs font-bold text-ink-2 hover:bg-mist flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden />
          دانلود پشتیبان
        </button>
      )}
    </>
  );

  const banner = isDemo ? (
    <div className="no-print bg-[#1E1216] text-white">
      <div className="max-w-6xl mx-auto px-4 lg:px-6 py-2.5 flex items-center justify-between gap-3 text-xs">
        <span className="text-white/85">نسخه‌ی آزمایشی: هرچه اینجا ثبت کنید با بستن صفحه پاک می‌شود.</span>
        <Link href="/plans" className="shrink-0 font-bold underline underline-offset-4">
          ساخت سالن واقعی
        </Link>
      </div>
    </div>
  ) : quotaReached ? (
    <div className="no-print bg-rose-50 border-b border-rose-200 text-rose-800">
      <div className="max-w-6xl mx-auto px-4 lg:px-6 py-2.5 flex items-center justify-between gap-3 text-xs">
        <span>سقف نوبت این ماه تمام شده؛ نوبت جدید ثبت نمی‌شود.</span>
        <Link href="/plans/" className="shrink-0 font-bold underline underline-offset-4">
          افزایش سهمیه
        </Link>
      </div>
    </div>
  ) : null;

  function openNewBooking(preset?: { staffId?: string; time?: string; date?: string }) {
    setNbError("");
    if (preset?.date) setNbDate(preset.date);
    if (preset?.staffId) {
      // اگر خدمت فعلی را این متخصص انجام نمی‌دهد، اولین خدمت او را انتخاب کن
      const current = services.find((s) => s.id === nbServiceId);
      if (current && !current.staffIds.includes(preset.staffId)) {
        const other = services.find((s) => s.active && s.staffIds.includes(preset.staffId!));
        if (other) setNbServiceId(other.id);
      }
      setNbStaffId(preset.staffId);
    }
    setNbTime(preset?.time ?? "");
    setShowAddBooking(true);
  }

  return (
    <>
    <AppShell
      brand={brand}
      nav={navItems}
      bottomIds={["notebook", "customers", "services", "staff"]}
      active={tab}
      onSelect={(id) => setTab(id as Tab)}
      primaryAction={{
        label: "نوبت جدید",
        onClick: () => openNewBooking({ date: tab === "notebook" && calDate >= todayIso ? calDate : todayIso }),
        disabled: quotaReached,
      }}
      headerActions={headerActions}
      footer={footer}
      banner={banner}
    >
      <div className="space-y-5">
        {/* 1. NOTEBOOK TAB */}
        {tab === "notebook" && <ErrorBoundary area="دفتر نوبت">{(
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted flex items-center gap-1.5">
                  <Icon3D name="waving-hand" size={20} />
                  {greeting}
                </p>
                <p className="text-lg font-bold text-ink mt-0.5">{salon.name}</p>
              </div>
              <div role="tablist" aria-label="نمای نوبت‌ها" className="inline-flex p-1 rounded-xl bg-surface border border-line">
                {(
                  [
                    { id: "day", label: "روز" },
                    { id: "list", label: "فهرست" },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={calView === v.id}
                    onClick={() => setCalView(v.id)}
                    className={`h-8 px-4 rounded-lg text-sm cursor-pointer transition ${
                      calView === v.id ? "bg-brand-fill text-white font-bold" : "text-muted hover:text-ink"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {[
                { icon: "spiral-calendar" as const, label: calDate === todayIso ? "نوبت امروز" : "نوبت این روز", value: toPersianDigits(dayApts.length) },
                { icon: "hourglass-not-done" as const, label: "در انتظار تایید", value: toPersianDigits(notebookStats.pendingApts) },
                { icon: "money-bag" as const, label: "درآمد این روز", value: dayIncome ? formatPrice(dayIncome).replace(" تومان", "") : "۰" },
              ].map((st) => (
                <div key={st.label} className="rounded-2xl bg-surface border border-line p-3 sm:p-4 flex items-center gap-2.5 min-w-0">
                  <Icon3D name={st.icon} size={30} className="hidden sm:block" />
                  <div className="min-w-0">
                    <div className="sm:hidden mb-1"><Icon3D name={st.icon} size={22} /></div>
                    <div className="text-base sm:text-lg font-bold text-ink truncate">{st.value}</div>
                    <div className="text-[11px] text-muted truncate">{st.label}</div>
                  </div>
                </div>
              ))}
            </div>

            {calView === "day" ? (
              <>
                <WeekStrip date={calDate} todayIso={todayIso} onChange={setCalDate} countsByDate={countsByDate} />
                <DayCalendar
                  date={calDate}
                  todayIso={todayIso}
                  staff={staff}
                  appointments={appointments}
                  services={services}
                  slotMinutes={salon.slotIntervalMinutes || 30}
                  onOpen={setOpenApt}
                  onEmptySlot={(staffId, time) => {
                    if (quotaReached) return;
                    if (calDate < todayIso) return;
                    openNewBooking({ staffId, time, date: calDate });
                  }}
                />
                <p className="text-xs text-faint flex items-center gap-1.5"><Icon3D name="light-bulb" size={16} />برای ثبت نوبت، روی جای خالی ستون هر متخصص بزنید.</p>
              </>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="w-4 h-4 text-faint absolute right-3 top-1/2 -translate-y-1/2" aria-hidden />
                    <input
                      type="search"
                      aria-label="جستجوی نوبت"
                      value={aptSearch}
                      onChange={(e) => setAptSearch(e.target.value)}
                      placeholder="نام، موبایل یا کد پیگیری"
                      className="w-full h-10 pr-9 pl-3 rounded-lg border border-line bg-surface text-sm focus:outline-none focus:border-brand"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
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
                        aria-pressed={statusFilter === pill.id}
                        onClick={() => setStatusFilter(pill.id)}
                        className={`h-8 px-3 rounded-full text-xs whitespace-nowrap transition cursor-pointer border ${
                          statusFilter === pill.id
                            ? "bg-ink text-canvas border-ink font-bold"
                            : "bg-surface text-muted border-line hover:border-muted/40"
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredAppointments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
                    <Icon3D name="spiral-notepad" size={48} />
                    نوبتی با این شرایط پیدا نشد.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {filteredAppointments.map((apt, i) => {
                      const srv = services.find((s) => s.id === apt.serviceId);
                      const stf = staff.find((s) => s.id === apt.staffId);
                      const meta = STATUS_META[apt.status];
                      const firstPast =
                        apt.date < todayIso && (i === 0 || filteredAppointments[i - 1].date >= todayIso);
                      return (
                        <Fragment key={apt.id}>
                          {firstPast && (
                            <li className="pt-3 pb-1 px-1 text-xs font-bold text-faint">نوبت‌های گذشته</li>
                          )}
                          <li className="flex items-center gap-3 px-3 py-3 rounded-2xl bg-surface border border-line hover:border-muted/30 transition">
                            <button
                              type="button"
                              onClick={() => setOpenApt(apt)}
                              className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                            >
                              <CategoryIcon kind={beautyKind(srv?.category, srv?.name)} size={42} />
                              <div className="w-12 shrink-0 text-center">
                                <div className="text-sm font-bold text-ink">{toPersianDigits(apt.time)}</div>
                                <div className="text-[11px] text-faint truncate">
                                  {apt.date === todayIso ? "امروز" : formatShortDate(apt.date)}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-ink truncate">{apt.customerName}</div>
                                <div className="text-xs text-muted truncate">
                                  {srv?.name || "—"} · {stf?.name || "—"}
                                </div>
                              </div>
                              <span className={`hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-bold shrink-0 ${meta.badgeClass}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                                {meta.label}
                              </span>
                              <span className={`sm:hidden w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} aria-label={meta.label} />
                            </button>
                            {apt.status === "pending" && (
                              <button
                                type="button"
                                onClick={() => updateAptStatus(apt.id, "confirmed")}
                                className="h-8 px-3 rounded-lg bg-brand-fill text-white text-xs font-bold shrink-0 cursor-pointer"
                              >
                                تایید
                              </button>
                            )}
                          </li>
                        </Fragment>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </div>
        )}</ErrorBoundary>}

        {/* 2. SERVICES TAB */}
        {tab === "services" && <ErrorBoundary area="خدمات">{(
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {toPersianDigits(services.filter((x) => x.active).length)} خدمت فعال
              </p>
              <button
                type="button"
                onClick={openNewService}
                className="h-10 px-4 rounded-lg bg-brand-fill text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden />
                خدمت جدید
              </button>
            </div>

            {services.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
                <Icon3D name="nail-polish" size={48} />
                هنوز خدمتی ثبت نشده. اولین خدمت را اضافه کنید تا مشتری‌ها بتوانند رزرو کنند.
              </div>
            ) : (
              Array.from(new Set(services.map((x) => x.category))).map((cat) => (
                <section key={cat} className="space-y-2.5">
                  <h2 className="text-sm font-bold text-ink px-1 flex items-center gap-2">
                    <CategoryIcon kind={beautyKind(cat)} size={30} rounded="rounded-xl" />
                    {cat}
                  </h2>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {services
                      .filter((x) => x.category === cat)
                      .map((s) => (
                        <li key={s.id} className={`flex items-center gap-3 p-3 rounded-2xl bg-surface border border-line ${s.active ? "" : "opacity-55"}`}>
                          <button
                            type="button"
                            onClick={() => openEditService(s)}
                            aria-label={`ویرایش ${s.name}`}
                            className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer rounded-xl -m-1 p-1 hover:bg-mist/60 transition"
                          >
                          <CategoryIcon kind={beautyKind(s.category, s.name)} size={44} />
                          <span className="block flex-1 min-w-0">
                            <span className="block text-sm font-bold text-ink truncate">{s.name}</span>
                            <span className="block text-xs text-muted truncate">
                              <span className="font-bold text-ink-2">{formatPrice(s.price)}</span>
                              {" · "}
                              {formatDuration(s.durationMinutes)}
                              {" · "}
                              {s.staffIds
                                .map((sid) => staff.find((x) => x.id === sid)?.name)
                                .filter(Boolean)
                                .join("، ") || "بدون متخصص"}
                            </span>
                          </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleServiceActive(s)}
                            aria-label={s.active ? `پنهان کردن ${s.name} از صفحه‌ی رزرو` : `نمایش ${s.name} در صفحه‌ی رزرو`}
                            title={s.active ? "پنهان کردن" : "نمایش"}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-faint hover:text-ink hover:bg-mist cursor-pointer shrink-0"
                          >
                            {s.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            aria-label={`حذف ${s.name}`}
                            onClick={() => setPendingDelete({ type: "service", id: s.id, label: s.name })}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-faint hover:text-rose-600 hover:bg-mist cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              ))
            )}

            <Sheet
              open={showSrvForm}
              onClose={() => setShowSrvForm(false)}
              title={editSrvId ? "ویرایش خدمت" : "خدمت جدید"}
              subtitle="نام، زمان، قیمت و متخصص‌هایی که این خدمت را انجام می‌دهند"
              size="lg"
              footer={
                <button type="submit" form="srv-form" disabled={busyAction} className="w-full h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer disabled:opacity-60">
                  {editSrvId ? "ذخیره‌ی تغییرات" : "افزودن خدمت"}
                </button>
              }
            >
            <form
              id="srv-form"
              onSubmit={addService}
              className="space-y-5"
            >

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="nb-1102" className="block text-xs font-bold text-muted mb-1.5">
                    نام خدمت *
                  </label>
                  <input id="nb-1102"
                    type="text"
                    required
                    placeholder="مثلاً: کاشت ژل ناخن"
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label htmlFor="nb-1116" className="block text-xs font-bold text-muted mb-1.5">
                    دسته‌بندی *
                  </label>
                  <select id="nb-1116"
                    value={srvCat}
                    onChange={(e) => setSrvCat(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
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
                  <label htmlFor="nb-1134" className="block text-xs font-bold text-muted mb-1.5">
                    مدت زمان انجام *
                  </label>
                  <select id="nb-1134"
                    value={srvDur}
                    onChange={(e) => setSrvDur(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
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
                  <label htmlFor="nb-1154" className="block text-xs font-bold text-muted mb-1.5">
                    قیمت (تومان) *
                  </label>
                  <input id="nb-1154"
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="مثلاً: ۴۵۰,۰۰۰"
                    value={srvPrice ? toPersianDigits(Number(srvPrice).toLocaleString("en-US")) : ""}
                    onChange={(e) => setSrvPrice(toEnglishDigits(e.target.value).replace(/[^0-9]/g, "").slice(0, 10))}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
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
                                : "bg-surface text-muted border-line hover:border-muted/40"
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
                      type="text"
                      inputMode="numeric"
                      value={toPersianDigits(srvCycle)}
                      onChange={(e) => setSrvCycle(toEnglishDigits(e.target.value).replace(/[^0-9]/g, "").slice(0, 3))}
                      placeholder="۳۰"
                      className="w-24 px-3 py-2 rounded-xl border border-line bg-surface text-xs text-center font-bold"
                    />
                    <span className="text-xs text-muted shrink-0">روز یک‌بار</span>
                  </div>
                  <p className="text-[11px] text-faint leading-relaxed">
                    برای اکستنشن یادآوری ترمیم (مثلاً ۲۸ روز برای ناخن، ۴۵ روز برای رنگ ریشه).
                  </p>
                </div>
              </div>

            </form>
            </Sheet>
          </div>
        )}</ErrorBoundary>}

        {/* 3. STAFF TAB */}
        {tab === "staff" && <ErrorBoundary area="متخصصین">{(
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {toPersianDigits(usage.staffCount)} از {usage.maxStaff ? toPersianDigits(usage.maxStaff) : "نامحدود"} متخصص فعال
              </p>
              <button
                type="button"
                onClick={openNewStaff}
                className="h-10 px-4 rounded-lg bg-brand-fill text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden />
                متخصص جدید
              </button>
            </div>

            {staff.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
                <Icon3D name="woman" size={48} />
                هنوز متخصصی ثبت نشده.
              </div>
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {staff.map((st) => (
                  <li key={st.id} className={`flex items-center gap-3 p-3 rounded-2xl bg-surface border border-line ${st.active ? "" : "opacity-55"}`}>
                    <button
                      type="button"
                      onClick={() => openEditStaff(st)}
                      aria-label={`ویرایش ${st.name}`}
                      className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer rounded-xl -m-1 p-1 hover:bg-mist/60 transition"
                    >
                    <span className="relative shrink-0">
                      <span className="w-11 h-11 rounded-full bg-blush text-brand font-bold flex items-center justify-center">
                        {st.name.trim().charAt(0)}
                      </span>
                      <span className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-surface border border-line flex items-center justify-center">
                        <Icon3D name={BEAUTY_ICON(st.specialty)} size={15} />
                      </span>
                    </span>
                    <span className="block flex-1 min-w-0">
                      <span className="block text-sm font-bold text-ink truncate">
                        {st.name}
                        {st.specialty && <span className="font-normal text-muted"> · {st.specialty}</span>}
                      </span>
                      <span className="block text-xs text-muted truncate">
                        {toPersianDigits(st.schedule.startTime)} تا {toPersianDigits(st.schedule.endTime)} ·{" "}
                        {PERSIAN_WEEKDAYS.filter((w) => st.schedule.workDays.includes(w.day))
                          .map((w) => w.short)
                          .join(" ")}
                      </span>
                    </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStaffActive(st)}
                      aria-label={st.active ? `غیرفعال کردن ${st.name}` : `فعال کردن ${st.name}`}
                      title={st.active ? "غیرفعال کردن" : "فعال کردن"}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-faint hover:text-ink hover:bg-mist cursor-pointer shrink-0"
                    >
                      {st.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`حذف ${st.name}`}
                      onClick={() => setPendingDelete({ type: "staff", id: st.id, label: st.name })}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-faint hover:text-rose-600 hover:bg-mist cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <Sheet
              open={showStfForm}
              onClose={() => setShowStfForm(false)}
              title={editStfId ? "ویرایش متخصص" : "متخصص جدید"}
              subtitle="نام، تخصص و روزها و ساعت‌های کاری"
              footer={
                <button type="submit" form="stf-form" disabled={busyAction} className="w-full h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer disabled:opacity-60">
                  {editStfId ? "ذخیره‌ی تغییرات" : "افزودن متخصص"}
                </button>
              }
            >
            <form
              id="stf-form"
              onSubmit={addStaff}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="nb-1338" className="block text-xs font-bold text-muted mb-1.5">
                    نام و نام خانوادگی *
                  </label>
                  <input id="nb-1338"
                    type="text"
                    required
                    placeholder="مثلاً: شیما اکبری"
                    value={stfName}
                    onChange={(e) => setStfName(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1351" className="block text-xs font-bold text-muted mb-1.5">
                    تخصص *
                  </label>
                  <input id="nb-1351"
                    type="text"
                    placeholder="مثلاً: ناخن‌کار حرفه‌ای"
                    value={stfSpec}
                    onChange={(e) => setStfSpec(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1363" className="block text-xs font-bold text-muted mb-1.5">
                    ساعت شروع حضور
                  </label>
                  <input id="nb-1363"
                    type="time"
                    value={stfStart}
                    onChange={(e) => setStfStart(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
                  />
                </div>
                <div>
                  <label htmlFor="nb-1374" className="block text-xs font-bold text-muted mb-1.5">
                    ساعت پایان حضور
                  </label>
                  <input id="nb-1374"
                    type="time"
                    value={stfEnd}
                    onChange={(e) => setStfEnd(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
                  />
                </div>
              </div>

              <div>
                <p className="block text-xs font-bold text-muted mb-1.5">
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

            </form>
            </Sheet>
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

              {filteredCustomers.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
                  <Icon3D name={cusSearch.trim() ? "magnifying-glass-tilted-left" : "busts-in-silhouette"} size={48} />
                  {cusSearch.trim()
                    ? "مشتری‌ای با این نام یا شماره پیدا نشد."
                    : "هنوز مشتری‌ای ثبت نشده. با اولین نوبت، مشتری خودکار به این فهرست اضافه می‌شود."}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCustomers.map((cus) => {
                  const visits = appointments.filter(
                    (a) => a.customerPhone === cus.phone && a.status !== "cancelled"
                  );
                  const lastVisit = visits
                    .filter((a) => a.date <= todayIso)
                    .reduce<string | null>((m, a) => (m && m > a.date ? m : a.date), null);
                  const isEditing = editingCusId === cus.id;
                  return (
                    <div
                      key={cus.id}
                      className="bg-surface rounded-2xl p-4 border border-line space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-blush text-brand font-bold flex items-center justify-center shrink-0">
                          {cus.name.trim().charAt(0)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-sm text-ink truncate">{cus.name}</div>
                          <div className="text-xs text-muted">
                            <span dir="ltr">{toPersianDigits(cus.phone)}</span>
                            {" · "}
                            {toPersianDigits(visits.length)} مراجعه
                            {lastVisit ? ` · آخرین: ${formatShortDate(lastVisit)}` : ""}
                          </div>
                        </div>
                        <a
                          href={`tel:${cus.phone}`}
                          aria-label={`تماس با ${cus.name}`}
                          title="تماس"
                          className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-ink-2 hover:bg-mist shrink-0"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                      </div>

                      {isEditing ? (
                        <form
                          className="space-y-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveCustomerNote(cus.id);
                          }}
                        >
                          <label htmlFor={`cus-note-${cus.id}`} className="block text-xs font-bold text-muted">
                            یادداشت تخصصی
                          </label>
                          <textarea
                            id={`cus-note-${cus.id}`}
                            rows={3}
                            value={cusNoteDraft}
                            onChange={(e) => setCusNoteDraft(e.target.value)}
                            placeholder="مثلاً: فرمول رنگ مو، حساسیت پوستی، طرح دلخواه..."
                            className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-sm leading-relaxed focus:outline-none focus:border-brand resize-y"
                          />
                          <div className="flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingCusId(null)}
                              className="h-10 px-4 rounded-xl border border-line text-sm font-bold text-ink-2 hover:bg-mist cursor-pointer"
                            >
                              انصراف
                            </button>
                            <button
                              type="submit"
                              className="h-10 px-5 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer"
                            >
                              ذخیره
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCusId(cus.id);
                            setCusNoteDraft(cus.notes || "");
                          }}
                          aria-label={`ویرایش یادداشت ${cus.name}`}
                          className="w-full flex items-center justify-between gap-2 bg-mist hover:bg-blush/50 px-3 py-2.5 rounded-xl text-xs text-right cursor-pointer transition"
                        >
                          <span className={`leading-relaxed ${cus.notes ? "text-ink-2" : "text-muted"}`}>
                            {cus.notes || "یادداشت تخصصی ثبت نشده است."}
                          </span>
                          <span className="text-brand font-bold shrink-0">{cus.notes ? "ویرایش" : "افزودن"}</span>
                        </button>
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
              <div className="bg-surface rounded-2xl p-5 border border-line flex items-start gap-3">
                <Icon3D name="bell" size={40} />
                <div>
                <h2 className="text-sm font-bold text-ink">
                  مشتریان در آستانه ترمیم یا مراجعه مجدد
                </h2>
                <p className="text-xs text-muted mt-1">
                  بر اساس دوره تکرار هر خدمت (مثلاً ۲۸ روز برای ناخن یا ۴۵ روز برای رنگ مو)
                  محاسبه شده است.
                </p>
                </div>
              </div>

              {retentionDue.length === 0 ? (
                <div className="bg-surface rounded-2xl p-8 text-center text-sm text-muted border border-dashed border-line flex flex-col items-center gap-3">
                  <Icon3D name="check-mark-button" size={44} />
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
                        className="bg-surface rounded-2xl p-4 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3">
                        <CategoryIcon kind={beautyKind(services.find((x) => x.id === item.serviceId)?.category, item.serviceName)} size={44} />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-ink">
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

                        </div>
                        <div className="grid grid-cols-4 sm:flex items-center gap-2 shrink-0">
                          <a
                            href={`sms:${item.customerPhone}?&body=${encodeURIComponent(msg)}`}
                            className="h-10 flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-brand-fill text-white text-xs font-bold"
                          >
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden />
                            <span>پیامک</span>
                          </a>
                          <a
                            href={`tel:${item.customerPhone}`}
                            className="h-10 flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-line hover:bg-mist text-xs font-bold text-ink-2"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden />
                            <span>تماس</span>
                          </a>
                          <a
                            href={`https://wa.me/${item.customerPhone.replace(/^0/, "98")}?text=${encodeURIComponent(msg)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="h-10 flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-line hover:bg-mist text-xs font-bold text-ink-2"
                          >
                            <span>واتساپ</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg);
                              setCopiedRetentionPhone(item.customerPhone);
                              setTimeout(() => setCopiedRetentionPhone(null), 2000);
                            }}
                            className="h-10 flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-line hover:bg-mist text-xs font-bold text-ink-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden />
                            <span>{copiedRetentionPhone === item.customerPhone ? "کپی شد" : "کپی"}</span>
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
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  {toPersianDigits(portfolio.length)} نمونه‌کار در صفحه‌ی رزرو
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPrtTitle("");
                    setPrtImg("");
                    setPrtBlob(null);
                    setShowPrtForm(true);
                  }}
                  className="h-10 px-4 rounded-lg bg-brand-fill text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden />
                  نمونه‌کار جدید
                </button>
              </div>

              {portfolio.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
                  <Icon3D name="framed-picture" size={48} />
                  هنوز نمونه‌کاری نگذاشته‌اید. عکس کارهای خوبتان مشتری‌های تازه را جذب می‌کند.
                </div>
              )}

              <Sheet
                open={showPrtForm}
                onClose={() => setShowPrtForm(false)}
                title="نمونه‌کار جدید"
                subtitle="عکس و عنوان کار؛ در صفحه‌ی رزرو مشتری نمایش داده می‌شود"
                footer={
                  <button type="submit" form="prt-form" disabled={busyAction} className="w-full h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer disabled:opacity-60">
                    ثبت در گالری
                  </button>
                }
              >
                <form id="prt-form" onSubmit={addPortfolioItem} className="space-y-4">
                  <label className="block cursor-pointer">
                    <span className="sr-only">انتخاب عکس</span>
                    <input type="file" accept="image/*" onChange={handlePortfolioFile} className="sr-only" />
                    {prtImg ? (
                      <span className="block relative rounded-2xl overflow-hidden border border-line aspect-[4/3] bg-mist">
                        <img src={prtImg} alt="پیش‌نمایش عکس انتخاب‌شده" className="w-full h-full object-cover" />
                        <span className="absolute bottom-2 left-2 px-3 py-1.5 rounded-lg bg-surface/90 text-xs font-bold text-ink-2">تغییر عکس</span>
                      </span>
                    ) : (
                      <span className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line aspect-[4/3] bg-mist/60 text-sm text-muted hover:border-brand transition">
                        <Icon3D name="camera" size={44} />
                        <span className="font-bold text-ink-2">انتخاب عکس از گوشی یا کامپیوتر</span>
                        <span className="text-xs">عکس خودکار کوچک و سبک می‌شود</span>
                      </span>
                    )}
                  </label>
                  <div>
                    <label htmlFor="prt-title" className="block text-xs font-bold text-muted mb-1.5">عنوان *</label>
                    <input
                      id="prt-title"
                      type="text"
                      required
                      placeholder="مثلاً: فرنچ مینیمال"
                      value={prtTitle}
                      onChange={(e) => setPrtTitle(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface focus:outline-none focus:border-brand"
                    />
                  </div>
                  <fieldset>
                    <legend className="block text-xs font-bold text-muted mb-1.5">دسته‌بندی</legend>
                    <div className="flex flex-wrap gap-2">
                      {Array.from(new Set(["ناخن", "مو", "پوست", "ابرو و مژه", "آرایش", ...services.map((s) => s.category)])).map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={prtCat === c}
                          onClick={() => setPrtCat(c)}
                          className={`h-9 px-3.5 rounded-full text-xs font-bold border cursor-pointer transition ${
                            prtCat === c ? "bg-ink text-canvas border-ink" : "bg-surface border-line text-ink-2 hover:bg-mist"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </form>
              </Sheet>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {portfolio.map((item) => (
                  <div
                    key={item.id}
                    className="bg-surface rounded-2xl overflow-hidden border border-line group"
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
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-faint hover:text-rose-600 hover:bg-mist cursor-pointer shrink-0"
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
      </div>
    </AppShell>

      <AppointmentSheet
        apt={openApt}
        onClose={() => setOpenApt(null)}
        services={services}
        staff={staff}
        appointments={appointments}
        onStatus={(id, st) => void updateAptStatus(id, st)}
      />

      <Sheet
        open={showAddBooking}
        onClose={() => setShowAddBooking(false)}
        title="نوبت جدید در دفتر"
        subtitle="برای مشتری تلفنی یا حضوری"
        size="lg"
        footer={
          <button
            type="submit"
            form="nb-form"
            disabled={busyAction}
            className="w-full h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            ثبت نوبت
          </button>
        }
      >
              <form
                id="nb-form"
                onSubmit={addNotebookAppointment}
                className="space-y-4"
              >

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="nb-825" className="block text-xs font-bold text-muted mb-1.5">
                      نام مشتری *
                    </label>
                    <input id="nb-825"
                      type="text"
                      required
                      value={nbName}
                      onChange={(e) => setNbName(e.target.value)}
                      placeholder="مثلاً: سحر محمدی"
                      className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
                    />
                  </div>
                  <div>
                    <label htmlFor="nb-838" className="block text-xs font-bold text-muted mb-1.5">
                      شماره موبایل *
                    </label>
                    <input id="nb-838"
                      type="tel"
                      required
                      dir="ltr"
                      value={nbPhone}
                      onChange={(e) => setNbPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface text-right"
                    />
                  </div>
                  <div>
                    <label htmlFor="nb-852" className="block text-xs font-bold text-muted mb-1.5">
                      انتخاب خدمت *
                    </label>
                    <select id="nb-852"
                      value={nbServiceId}
                      onChange={(e) => {
                        setNbServiceId(e.target.value);
                        setNbStaffId("any");
                        setNbTime("");
                      }}
                      className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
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
                    <label htmlFor="nb-875" className="block text-xs font-bold text-muted mb-1.5">
                      متخصص (فقط متخصصین این خدمت)
                    </label>
                    <select id="nb-875"
                      value={nbStaffId}
                      onChange={(e) => {
                        setNbStaffId(e.target.value);
                        setNbTime("");
                      }}
                      className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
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

                  <div className="sm:col-span-2">
                    <div className="block text-xs font-bold text-muted mb-1.5" id="nb-time-label">
                      ساعت آزاد *
                    </div>
                    {availableNbSlots.length === 0 ? (
                      <p className="text-sm text-muted bg-mist rounded-lg px-3 py-2.5">
                        در این روز ساعت خالی برای این خدمت و متخصص نیست.
                      </p>
                    ) : (
                      <div role="group" aria-labelledby="nb-time-label" className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                        {availableNbSlots.map((slot) => (
                          <button
                            key={slot.time}
                            type="button"
                            aria-pressed={nbTime === slot.time}
                            onClick={() => setNbTime(slot.time)}
                            className={`h-10 rounded-lg text-sm border transition cursor-pointer ${
                              nbTime === slot.time
                                ? "bg-brand-fill text-white border-transparent font-bold"
                                : "border-line text-ink hover:border-brand"
                            }`}
                          >
                            {toPersianDigits(slot.time)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  value={nbNotes}
                  onChange={(e) => setNbNotes(e.target.value)}
                  placeholder="یادداشت (اختیاری)..."
                  className="w-full h-11 px-3 rounded-lg border border-line text-sm bg-surface"
                />

                {nbError && (
                  <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{nbError}</div>
                )}

              </form>
      </Sheet>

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
    </>
  );
}
