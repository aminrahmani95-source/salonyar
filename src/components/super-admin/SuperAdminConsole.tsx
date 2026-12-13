"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Download,
  KeyRound,
  Power,
  UserCheck,
  UserX,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Layers,
  LogOut,
  Plus,
  Search,
  Server,
  Settings,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import {
  BRAND_ACCENTS,
  EXTENSION_CATALOG,
  PLAN_PRESETS,
  USD_TO_TOMAN,
  calculateMonthlyPrice,
  calculateMonthlyPriceUsd,
} from "@/lib/extensions";
import { formatPrice, toEnglishDigits, toPersianDigits } from "@/lib/format";
import { ClientErrorReport, ExtensionKey, PlanId, PurchaseOrder, SalonWithStats } from "@/lib/types";
import { errorMessage, getBackend } from "@/lib/backend";
import type { SalonPlanPatch } from "@/lib/backend/types";
import { useLiveReload } from "@/lib/useLiveReload";
import { salonAdminHref, salonPublicHref } from "@/lib/paths";
import { downloadJson } from "@/lib/download";
import { compressImage } from "@/lib/image";
import { PasswordDialog, suggestPassword } from "@/components/shared/PasswordDialog";
import { SchemaBanner } from "./SchemaBanner";
import { SalonLogo } from "@/components/shared/SalonLogo";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ToastRegion, useToasts } from "@/components/shared/ToastRegion";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export function SuperAdminConsole() {
  const backend = useMemo(() => getBackend(), []);
  const [tab, setTab] = useState<"salons" | "orders" | "finance">("salons");
  const [salons, setSalons] = useState<SalonWithStats[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [usdRate, setUsdRate] = useState<number>(USD_TO_TOMAN);
  const [usdRateDraft, setUsdRateDraft] = useState<string>(String(USD_TO_TOMAN));
  const [cardNumber, setCardNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [savingRate, setSavingRate] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [salonSearch, setSalonSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<"all" | PlanId>("all");
  const [confirmDeleteSalon, setConfirmDeleteSalon] = useState<SalonWithStats | null>(null);
  const [approvingOrder, setApprovingOrder] = useState<PurchaseOrder | null>(null);
  const [resettingOwner, setResettingOwner] = useState<SalonWithStats | null>(null);
  const [errorReports, setErrorReports] = useState<ClientErrorReport[] | null>(null);
  const { toasts, pushToast, dismissToast } = useToasts();

  // Create form
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPassword, setOwnerPassword] = useState(() => suggestPassword());
  const [planId, setPlanId] = useState<PlanId>("starter");
  const [accentColor, setAccentColor] = useState("#18181B");
  const [logoBlob, setLogoBlob] = useState<Blob | null>(null);
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const loadSalons = useCallback(async () => {
    try {
      const [overview, orderList, settings] = await Promise.all([
        backend.getPlatformOverview(),
        backend.listOrders(),
        backend.getPlatformSettings(),
      ]);
      setLoadError("");
      setSalons(overview);
      setOrders(orderList);
      setUsdRate(settings.usdToTomanRate);
      setUsdRateDraft(String(settings.usdToTomanRate));
      setCardNumber(settings.paymentCard.cardNumber);
      setHolderName(settings.paymentCard.holderName);
      setBankName(settings.paymentCard.bankName);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void loadSalons();
  }, [loadSalons]);

  // new orders and salon changes appear without refreshing the page
  useLiveReload(backend, ["orders", "salons"], null, loadSalons);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === "pending").length,
    [orders]
  );

  const totals = useMemo(() => {
    const totalSalons = salons.length;
    const totalMonthlyBookings = salons.reduce((s, x) => s + x.stats.usedThisMonth, 0);
    const active = salons.filter((s) => s.active);
    const totalMrr = active.reduce((s, x) => s + calculateMonthlyPrice(x, usdRate), 0);
    const totalMrrUsd = active.reduce((s, x) => s + calculateMonthlyPriceUsd(x), 0);
    return { totalSalons, totalMonthlyBookings, totalMrr, totalMrrUsd, activeSalons: active.length };
  }, [salons, usdRate]);

  async function handleSaveUsdRate(e: React.FormEvent) {
    e.preventDefault();
    setSavingRate(true);
    try {
      const data = await backend.updatePlatformSettings({
        usdToTomanRate: Number(toEnglishDigits(usdRateDraft).replace(/[,٬_\s]/g, "")),
        paymentCard: { cardNumber, holderName, bankName },
      });
      setUsdRate(data.usdToTomanRate);
      setUsdRateDraft(String(data.usdToTomanRate));
      pushToast(`نرخ دلار (${formatPrice(data.usdToTomanRate)}) و کارت واریز ذخیره شد`);
    } catch (err) {
      pushToast(errorMessage(err), "error");
    } finally {
      setSavingRate(false);
    }
  }

  async function rejectOrder(id: string) {
    try {
      await backend.reviewOrder(id, "reject");
      pushToast("سفارش رد شد", "info");
      await loadSalons();
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function approveOrder(password: string) {
    if (!approvingOrder) return;
    // errors are shown inside the password dialog
    await backend.reviewOrder(approvingOrder.id, "approve", password);
    const phone = approvingOrder.ownerPhone;
    setApprovingOrder(null);
    pushToast(`سالن فعال شد. موبایل ${toPersianDigits(phone)} و رمز ${password} را به مدیر سالن بدهید.`);
    await loadSalons();
  }

  async function resetOwnerPassword(password: string) {
    if (!resettingOwner?.owner) return;
    await backend.setUserPassword(resettingOwner.owner.userId, password);
    setResettingOwner(null);
    pushToast(`رمز جدید: ${password} — آن را به مدیر سالن بدهید.`);
  }

  async function toggleOwnerActive(salon: SalonWithStats) {
    if (!salon.owner) return;
    try {
      await backend.setUserActive(salon.owner.userId, !salon.owner.active);
      pushToast(`حساب مدیر «${salon.name}» ${salon.owner.active ? "غیرفعال" : "فعال"} شد`, "info");
      await loadSalons();
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function toggleSalonActive(salon: SalonWithStats) {
    try {
      await backend.updateSalonPlan(salon.id, { active: !salon.active });
      pushToast(
        salon.active ? `سالن «${salon.name}» متوقف شد (رزرو آنلاین بسته شد)` : `سالن «${salon.name}» دوباره فعال شد`,
        "info"
      );
      await loadSalons();
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  const filteredSalons = useMemo(() => {
    return salons.filter((s) => {
      if (planFilter !== "all" && s.planId !== planFilter) return false;
      const q = toEnglishDigits(salonSearch).trim().toLowerCase();
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.ownerPhone.includes(q)
      );
    });
  }, [salons, planFilter, salonSearch]);

  async function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLogoBlob(await compressImage(file, 512));
    } catch (err) {
      e.target.value = "";
      pushToast(errorMessage(err), "error");
    }
  }

  async function handleCreateSalon(e: React.FormEvent) {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    const preset = PLAN_PRESETS.find((p) => p.id === planId) || PLAN_PRESETS[0];
    try {
      await backend.createSalon({
        name,
        slug,
        ownerPhone,
        ownerPassword,
        planId,
        extensions: preset.extensions,
        quota: preset.quota,
        accentColor,
        logo: logoBlob,
      });
      pushToast(`سالن «${name}» ساخته شد. ورود مدیر: ${toPersianDigits(ownerPhone)} • رمز ${ownerPassword}`);
      setName("");
      setSlug("");
      setOwnerPhone("");
      setOwnerPassword(suggestPassword());
      setLogoBlob(null);
      setShowCreate(false);
      await loadSalons();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function savePlan(salon: SalonWithStats, patch: SalonPlanPatch, message: string) {
    try {
      await backend.updateSalonPlan(salon.id, patch);
      pushToast(message);
      await loadSalons();
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function toggleExtension(salon: SalonWithStats, key: ExtensionKey) {
    const enabled = !salon.extensions[key];
    const extMeta = EXTENSION_CATALOG.find((e) => e.key === key);
    await savePlan(
      salon,
      { planId: "custom", extensions: { [key]: enabled } },
      `${extMeta?.title || key} برای ${salon.name} ${enabled ? "فعال" : "غیرفعال"} شد`
    );
  }

  async function updateQuota(
    salon: SalonWithStats,
    field: "maxMonthlyBookings" | "maxStaff" | "maxMonthlySms",
    value: number
  ) {
    await savePlan(salon, { quota: { [field]: value } }, "سهمیه سالن به‌روزرسانی شد");
  }

  async function applyPreset(salon: SalonWithStats, presetId: PlanId) {
    const preset = PLAN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    await savePlan(
      salon,
      { planId: preset.id, extensions: preset.extensions, quota: preset.quota },
      `پلن «${preset.name}» برای ${salon.name} اعمال شد`
    );
  }

  async function deleteSalon(id: string) {
    const targetName = salons.find((s) => s.id === id)?.name;
    setConfirmDeleteSalon(null);
    try {
      await backend.deleteSalon(id);
      pushToast(`سالن «${targetName || ""}» حذف شد`, "info");
      await loadSalons();
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function downloadBackup() {
    try {
      const data = await backend.exportBackup();
      const d = new Date();
      downloadJson(data, `salonyar-full-backup-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}.json`);
      pushToast("فایل پشتیبان کامل دانلود شد. آن را در جای امنی نگه دارید.");
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function loadErrorReports() {
    try {
      setErrorReports(await backend.listErrorReports());
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function clearErrorReports() {
    try {
      await backend.clearErrorReports();
      setErrorReports([]);
    } catch (err) {
      pushToast(errorMessage(err), "error");
    }
  }

  async function logout() {
    await backend.signOut();
    window.location.reload();
  }

  return (
    <div className="min-h-dvh bg-canvas pb-16">
      {/* Header */}
      <header className="bg-gradient-to-l from-[#2D111C] via-[#531B31] to-[#8B324F] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-surface text-ink flex items-center justify-center font-black">
              م
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold">سیستم مادر پلتفرم</h1>
              <p className="hidden sm:block text-[11px] text-faint">
                مدیریت سالن‌ها، سهمیه‌بندی سرور و فعال‌سازی اکستنشن‌ها
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle tone="onDark" />
            <Link
              href="/"
              aria-label="صفحه اصلی"
              className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 rounded-xl transition"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">صفحه اصلی</span>
            </Link>
            <button
              type="button"
              onClick={downloadBackup}
              className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 rounded-xl transition cursor-pointer"
              title="دانلود پشتیبان کامل همه‌ی سالن‌ها"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">پشتیبان</span>
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="خروج"
              className="p-2 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)] text-faint hover:text-white transition cursor-pointer"
              title="خروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 mt-6 space-y-6">
        <SchemaBanner backend={backend} />
        {loadError && (
          <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <button type="button" onClick={() => void loadSalons()} className="px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-bold cursor-pointer">
              تلاش دوباره
            </button>
          </div>
        )}
        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>تعداد سالن‌ها</span>
              <Building2 className="w-4 h-4 text-ink" />
            </div>
            <div className="text-2xl font-extrabold text-ink mt-1.5">
              {toPersianDigits(totals.totalSalons)}
            </div>
          </div>

          <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>سالن‌های فعال</span>
              <Layers className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-ink mt-1.5">
              {toPersianDigits(totals.activeSalons)}
            </div>
          </div>

          <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>کل نوبت‌های این ماه سرور</span>
              <Server className="w-4 h-4 text-ink" />
            </div>
            <div className="text-2xl font-extrabold text-ink mt-1.5">
              {toPersianDigits(totals.totalMonthlyBookings)}
            </div>
          </div>

          <div className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-4 border border-line">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>درآمد اشتراک ماهانه (MRR)</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-emerald-700 mt-1.5 truncate">
              {formatPrice(totals.totalMrr)}
            </div>
            <div className="text-[11px] font-bold text-faint" dir="ltr">
              ${totals.totalMrrUsd} / month
            </div>
          </div>
        </div>

        {/* Super Admin Tabs */}
        <div role="tablist" aria-label="بخش‌های سیستم مادر" className="flex flex-wrap gap-2">
          {[
            { id: "salons", label: "سالن‌های فعال", icon: Building2 },
            { id: "orders", label: "سفارش‌های خرید", icon: CreditCard, badge: pendingOrdersCount },
            { id: "finance", label: "تنظیمات مالی و نرخ دلار", icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id as "salons" | "orders" | "finance")}
                className={`flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white border-brand shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)]"
                    : "bg-surface text-muted border-line hover:border-[#C69C6D]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {"badge" in item && item.badge ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      active ? "bg-amber-400 text-ink" : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {toPersianDigits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* TAB: FINANCE & USD RATE */}
        {tab === "finance" && (
          <form
            onSubmit={handleSaveUsdRate}
            className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-6 border border-line space-y-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-ink">
                نرخ روز دلار و اطلاعات کارت واریز وجه
              </h2>
              <p className="text-xs text-muted mt-0.5">
                قیمت دلاری فقط در سیستم مادر نمایش داده می‌شود و در صفحات عمومی معادل تومانی محاسبه
                می‌گردد.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="sa-494" className="block text-xs font-bold text-ink-2 mb-1.5">
                  نرخ روز دلار (تومان) *
                </label>
                <input id="sa-494"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={usdRateDraft}
                  onChange={(e) => setUsdRateDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm font-bold text-center"
                />
              </div>
              <div>
                <label htmlFor="sa-507" className="block text-xs font-bold text-ink-2 mb-1.5">
                  شماره کارت مقصد *
                </label>
                <input id="sa-507"
                  type="text"
                  dir="ltr"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-xs font-mono text-center"
                />
              </div>
              <div>
                <label htmlFor="sa-519" className="block text-xs font-bold text-ink-2 mb-1.5">نام صاحب حساب</label>
                <input id="sa-519"
                  type="text"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-xs"
                />
              </div>
              <div>
                <label htmlFor="sa-528" className="block text-xs font-bold text-ink-2 mb-1.5">نام بانک</label>
                <input id="sa-528"
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingRate}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {savingRate ? "در حال ذخیره..." : "ذخیره تنظیمات مالی و اعمال نرخ دلار"}
            </button>
          </form>
        )}

        {tab === "finance" && (
          <section className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-6 border border-line space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-ink">گزارش خطاهای برنامه</h2>
                <p className="text-sm text-muted mt-0.5">
                  خطاهایی که روی گوشی یا مرورگر کاربران رخ داده، خودکار اینجا ثبت می‌شود.
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => void loadErrorReports()} className="px-4 py-2 rounded-xl border border-line text-sm font-bold cursor-pointer">
                  {errorReports === null ? "نمایش گزارش‌ها" : "به‌روزرسانی"}
                </button>
                {errorReports && errorReports.length > 0 && (
                  <button type="button" onClick={() => void clearErrorReports()} className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 text-sm font-bold cursor-pointer">
                    پاک کردن همه
                  </button>
                )}
              </div>
            </div>
            {errorReports !== null &&
              (errorReports.length === 0 ? (
                <p className="text-sm text-emerald-700">هیچ خطایی ثبت نشده است.</p>
              ) : (
                <ul className="space-y-2 max-h-96 overflow-y-auto">
                  {errorReports.map((r) => (
                    <li key={r.id} className="p-3 rounded-xl bg-canvas border border-line text-sm space-y-1">
                      <div className="flex flex-wrap gap-2 text-xs text-muted">
                        <span>{new Date(r.createdAt).toLocaleString("fa-IR")}</span>
                        <span dir="ltr">{r.context}</span>
                        {r.salonSlug && <span dir="ltr">/{r.salonSlug}</span>}
                        {r.page && <span dir="ltr">{r.page}</span>}
                      </div>
                      <div className="text-ink break-words" dir="auto">{r.message}</div>
                    </li>
                  ))}
                </ul>
              ))}
          </section>
        )}

        {/* TAB: PENDING & PAST ORDERS */}
        {tab === "orders" && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-10 text-center text-xs text-faint border border-line">
                هنوز هیچ سفارش خریدی از صفحه اصلی ثبت نشده است.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-surface rounded-2xl shadow-[0_8px_24px_-14px_rgba(38,19,27,0.09)] p-5 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-ink">{ord.salonName}</span>
                      <span dir="ltr" className="text-[11px] font-mono bg-blush px-2 py-0.5 rounded-md">
                        /s/{ord.salonSlug}
                      </span>
                      <span dir="ltr" className="text-[11px] font-bold text-muted">
                        {ord.orderCode}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          ord.status === "approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : ord.status === "rejected"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {ord.status === "approved"
                          ? "تایید شده"
                          : ord.status === "rejected"
                          ? "رد شده"
                          : "در انتظار تایید"}
                      </span>
                    </div>

                    <div className="text-xs text-muted flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        مدیر: <strong dir="ltr">{ord.ownerPhone}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        مبلغ: <strong className="text-ink">{formatPrice(ord.amountToman)}</strong>{" "}
                        (<span dir="ltr">${ord.amountUsdSnapshot}</span>)
                      </span>
                      <span>•</span>
                      <span>
                        شماره پیگیری واریز: <strong dir="ltr">{ord.paymentRef}</strong>
                      </span>
                      {ord.payerCardLast4 && (
                        <span>(کارت {toPersianDigits(ord.payerCardLast4)})</span>
                      )}
                    </div>
                  </div>

                  {ord.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setApprovingOrder(ord)}
                        className="flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تایید پرداخت و فعال‌سازی</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectOrder(ord.id)}
                        className="flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رد</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: SALONS */}
        {tab === "salons" && (
          <>
            {/* Action & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-faint absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={salonSearch}
                onChange={(e) => setSalonSearch(e.target.value)}
                placeholder="جستجوی نام سالن، slug یا موبایل..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-line bg-surface text-xs focus:outline-none focus:border-brand"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "all", label: "همه" },
                  { id: "starter", label: "شروع" },
                  { id: "growth", label: "رشد" },
                  { id: "pro", label: "حرفه‌ای" },
                  { id: "custom", label: "اختصاصی" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPlanFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    planFilter === f.id
                      ? "bg-[#2D111C] text-[#F3E6D8]"
                      : "bg-surface text-muted border border-line hover:border-[#C69C6D]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)] text-white text-xs font-bold transition cursor-pointer shrink-0"
          >
            {showCreate ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreate ? "بستن فرم" : "افزودن سالن جدید"}</span>
          </button>
        </div>

        {/* Create Salon Form */}
        {showCreate && (
          <form
            onSubmit={handleCreateSalon}
            className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-6 border border-line shadow-xs space-y-5"
          >
            <h3 className="text-sm font-extrabold text-ink">ثبت سالن زیبایی جدید</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="sa-734" className="block text-xs font-semibold text-muted mb-1">نام سالن *</label>
                <input id="sa-734"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثلاً: استودیو مریم"
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs"
                />
              </div>
              <div>
                <label htmlFor="sa-745" className="block text-xs font-semibold text-muted mb-1">
                  آدرس اختصاصی (Slug) *
                </label>
                <input id="sa-745"
                  type="text"
                  required
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="maryam-studio"
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs"
                />
              </div>
              <div>
                <label htmlFor="sa-759" className="block text-xs font-semibold text-muted mb-1">
                  موبایل مدیر سالن *
                </label>
                <input id="sa-759"
                  type="tel"
                  required
                  dir="ltr"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs text-right"
                />
              </div>
              <div>
                <label htmlFor="sa-773" className="block text-xs font-semibold text-muted mb-1">
                  رمز ورود مدیر سالن * (حداقل ۶ کاراکتر)
                </label>
                <input id="sa-773"
                  type="text"
                  required
                  minLength={6}
                  dir="ltr"
                  autoComplete="off"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs font-mono text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label htmlFor="sa-791" className="block text-xs font-semibold text-muted mb-1.5">
                  پلن اولیه
                </label>
                <select id="sa-791"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value as PlanId)}
                  className="w-full px-3 py-2.5 rounded-xl border border-line text-xs bg-surface"
                >
                  {PLAN_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="block text-xs font-semibold text-muted mb-1.5">
                  رنگ برند سالن
                </p>
                <div className="flex items-center gap-2 pt-1">
                  {BRAND_ACCENTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAccentColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                      aria-label={`رنگ ${c.label}`}
                      aria-pressed={accentColor === c.hex}
                      className={`w-7 h-7 rounded-full transition cursor-pointer ${
                        accentColor === c.hex ? "ring-2 ring-offset-2 ring-brand scale-110" : ""
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="sa-828" className="block text-xs font-semibold text-muted mb-1.5">
                  لوگوی سالن (اختیاری)
                </label>
                <input id="sa-828"
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFile}
                  className="text-xs text-muted file:ml-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blush file:text-ink-2 file:font-semibold cursor-pointer"
                />
              </div>
            </div>

            {createError && (
              <div className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl">{createError}</div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {creating ? "در حال ساخت..." : "ساخت سالن و حساب مدیر"}
            </button>
          </form>
        )}

        {/* Salons List */}
        {loading ? (
          <div className="text-center py-12 text-xs text-faint">در حال بارگذاری...</div>
        ) : filteredSalons.length === 0 ? (
          <div className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-10 text-center text-xs text-faint border border-line">
            سالنی با این فیلتر یافت نشد.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSalons.map((salon) => {
              const maxBookings = salon.quota.maxMonthlyBookings;
              const usagePct =
                maxBookings > 0
                  ? Math.min(100, Math.round((salon.stats.usedThisMonth / maxBookings) * 100))
                  : 0;
              const monthlyPrice = calculateMonthlyPrice(salon, usdRate);
              const monthlyPriceUsd = calculateMonthlyPriceUsd(salon);

              return (
                <div
                  key={salon.id}
                  className="bg-surface rounded-3xl shadow-[0_10px_35px_-15px_rgba(38,19,27,0.1)] p-5 sm:p-6 border border-line space-y-5"
                >
                  {/* Salon Header Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <SalonLogo
                        name={salon.name}
                        logoUrl={salon.branding.logoUrl}
                        accentColor={salon.branding.accentColor}
                        size="md"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-base text-ink">{salon.name}</h3>
                          <span
                            dir="ltr"
                            className="text-[11px] font-mono bg-blush text-muted px-2 py-0.5 rounded-md"
                          >
                            /s/{salon.slug}
                          </span>
                        </div>
                        <div className="text-xs text-muted mt-0.5">
                          مدیر: <span dir="ltr">{salon.ownerPhone}</span> •{" "}
                          {toPersianDigits(salon.stats.staffCount)} متخصص •{" "}
                          {toPersianDigits(salon.stats.serviceCount)} خدمت
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="px-3.5 py-2 rounded-xl bg-mist border border-line text-xs">
                        <span className="text-muted">تعرفه ماهانه: </span>
                        <strong className="text-ink" dir="ltr">${monthlyPriceUsd}</strong>
                        <span className="text-faint mx-1">•</span>
                        <strong className="text-ink">{formatPrice(monthlyPrice)}</strong>
                      </div>
                      <Link
                        href={salonAdminHref(salon.slug)}
                        className="flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 shadow-[0_8px_20px_-8px_rgba(139,50,79,0.5)] text-white text-xs font-bold transition"
                      >
                        <span>دفتر نوبت</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <Link
                        href={salonPublicHref(salon.slug)}
                        className="flex items-center gap-1 px-3 py-2 rounded-xl border border-line hover:bg-mist text-ink-2 text-xs font-bold transition"
                      >
                        <span>صفحه مشتری</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSalon(salon)}
                        className="p-2 text-faint hover:text-rose-600 cursor-pointer"
                        title="حذف سالن"
                        aria-label={`حذف سالن ${salon.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Owner account & salon status */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2.5 py-1 rounded-full font-bold ${salon.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                      {salon.active ? "سالن فعال" : "سالن متوقف"}
                    </span>
                    {salon.owner ? (
                      <>
                        <span className="text-muted">
                          حساب مدیر: <strong className="text-ink">{salon.owner.name}</strong>{" "}
                          <span dir="ltr">{salon.owner.phone}</span>
                          {!salon.owner.active && <span className="text-rose-700 font-bold"> (غیرفعال)</span>}
                        </span>
                        <button
                          type="button"
                          onClick={() => setResettingOwner(salon)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line hover:bg-mist font-bold cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          تغییر رمز
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleOwnerActive(salon)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line hover:bg-mist font-bold cursor-pointer"
                        >
                          {salon.owner.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {salon.owner.active ? "غیرفعال کردن حساب" : "فعال کردن حساب"}
                        </button>
                      </>
                    ) : (
                      <span className="text-amber-800">این سالن حساب مدیر ندارد</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleSalonActive(salon)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line hover:bg-mist font-bold cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      {salon.active ? "توقف سالن" : "فعال‌سازی سالن"}
                    </button>
                  </div>

                  {/* Plan Presets & Server Quotas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-mist rounded-2xl p-4 border border-line">
                    {/* Plan Quick Switch */}
                    <div>
                      <p className="block text-[11px] font-bold text-muted mb-1.5">
                        تغییر سریع پلن پایه
                      </p>
                      <div className="flex gap-1.5">
                        {PLAN_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => applyPreset(salon, p.id)}
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              salon.planId === p.id
                                ? "bg-brand-fill text-white border-brand"
                                : "bg-surface text-muted border-line hover:border-[#C69C6D]"
                            }`}
                          >
                            {p.id === "starter" ? "شروع" : p.id === "growth" ? "رشد" : "حرفه‌ای"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Monthly Booking Quota */}
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-bold text-muted">سهمیه نوبت ماهانه سرور</span>
                        <span className="font-bold text-ink-2">
                          {toPersianDigits(salon.stats.usedThisMonth)} از{" "}
                          {maxBookings === 0 ? "نامحدود" : toPersianDigits(maxBookings)}
                        </span>
                      </div>
                      <select
                        value={salon.quota.maxMonthlyBookings}
                        onChange={(e) =>
                          updateQuota(salon, "maxMonthlyBookings", Number(e.target.value))
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold"
                      >
                        <option value={100}>تا ۱۰۰ نوبت در ماه (پایه)</option>
                        <option value={200}>تا ۲۰۰ نوبت در ماه</option>
                        <option value={300}>تا ۳۰۰ نوبت در ماه</option>
                        <option value={500}>تا ۵۰۰ نوبت در ماه</option>
                        <option value={0}>نامحدود (VIP)</option>
                      </select>
                      {maxBookings > 0 && (
                        <div className="h-1.5 bg-line rounded-full mt-2 overflow-hidden">
                          <div
                            style={{ width: `${usagePct}%` }}
                            className={`h-full rounded-full ${
                              usagePct >= 90 ? "bg-rose-600" : "bg-brand-fill"
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Staff Quota */}
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-bold text-muted">سقف تعداد متخصصین</span>
                        <span className="font-bold text-ink-2">
                          {toPersianDigits(salon.stats.staffCount)} فعال
                        </span>
                      </div>
                      <select
                        value={salon.quota.maxStaff}
                        onChange={(e) => updateQuota(salon, "maxStaff", Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold"
                      >
                        <option value={2}>حداکثر ۲ متخصص</option>
                        <option value={6}>حداکثر ۶ متخصص</option>
                        <option value={15}>حداکثر ۱۵ متخصص</option>
                        <option value={0}>نامحدود</option>
                      </select>
                    </div>

                    {/* SMS Quota Pack */}
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-bold text-muted">بسته پیامک ماهانه</span>
                        <span className="font-bold text-ink-2">
                          {(salon.quota.maxMonthlySms ?? 0) === 0
                            ? "غیرفعال"
                            : `${toPersianDigits(salon.quota.maxMonthlySms ?? 0)} عدد`}
                        </span>
                      </div>
                      <select
                        value={salon.quota.maxMonthlySms ?? 0}
                        onChange={(e) => updateQuota(salon, "maxMonthlySms", Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold"
                      >
                        <option value={0}>بدون پیامک (۰ عدد)</option>
                        <option value={300}>۳۰۰ پیامک / ماه (+$3)</option>
                        <option value={600}>۶۰۰ پیامک / ماه (+$5)</option>
                        <option value={1000}>۱٬۰۰۰ پیامک / ماه (+$8)</option>
                      </select>
                    </div>
                  </div>

                  {/* Extension Toggles */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-muted">
                      اکستنشن‌های فعال برای این سالن:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {EXTENSION_CATALOG.map((ext) => {
                        const enabled = salon.extensions[ext.key];
                        return (
                          <button
                            key={ext.key}
                            type="button"
                            onClick={() => toggleExtension(salon, ext.key)}
                            aria-label={`${ext.title}: ${enabled ? "فعال" : "غیرفعال"}`}
                            aria-pressed={enabled}
                            className={`p-3 rounded-2xl border text-right transition cursor-pointer flex items-center justify-between gap-3 ${
                              enabled
                                ? "border-zinc-900 bg-[#2D111C] text-[#F3E6D8]"
                                : "border-line bg-surface text-ink-2 hover:border-[#C69C6D]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{ext.title}</div>
                              <div
                                className={`text-[10px] mt-0.5 ${
                                  enabled ? "text-[#E6D5DA]" : "text-faint"
                                }`}
                              >
                                +${ext.monthlyPriceUsd} ({formatPrice(ext.monthlyPriceUsd * usdRate)}) / ماه
                              </div>
                            </div>
                            <span
                              className={`w-9 h-5 rounded-full p-0.5 transition shrink-0 flex items-center ${
                                enabled ? "bg-emerald-500 justify-start" : "bg-line justify-end"
                              }`}
                            >
                              <span className="w-4 h-4 rounded-full bg-surface shadow-xs" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmDeleteSalon)}
        title={`حذف سالن «${confirmDeleteSalon?.name || ""}»`}
        description="با حذف این سالن، تمام خدمات، متخصصین، نوبت‌ها، مشتریان و حساب ورود مدیرش برای همیشه پاک می‌شود و قابل برگشت نیست. اگر فقط می‌خواهید موقتاً بسته شود، «توقف سالن» را بزنید. قبل از حذف، از دکمه‌ی «پشتیبان» یک نسخه بگیرید."
        onConfirm={() => confirmDeleteSalon && deleteSalon(confirmDeleteSalon.id)}
        onCancel={() => setConfirmDeleteSalon(null)}
      />
      <PasswordDialog
        open={Boolean(approvingOrder)}
        title={`تایید سفارش «${approvingOrder?.salonName || ""}»`}
        description={`سالن ساخته و حساب مدیر با موبایل ${approvingOrder?.ownerPhone || ""} ایجاد می‌شود. یک رمز اولیه برای او تعیین کنید (می‌تواند بعداً خودش عوضش کند).`}
        confirmLabel="تایید و ساخت سالن"
        onConfirm={approveOrder}
        onCancel={() => setApprovingOrder(null)}
      />
      <PasswordDialog
        open={Boolean(resettingOwner)}
        title={`رمز جدید برای مدیر «${resettingOwner?.name || ""}»`}
        description="رمز قبلی دیگر کار نمی‌کند. رمز جدید را به مدیر سالن بدهید."
        confirmLabel="ثبت رمز جدید"
        onConfirm={resetOwnerPassword}
        onCancel={() => setResettingOwner(null)}
      />
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
