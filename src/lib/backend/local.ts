/**
 * Local (no-server) backend: sample data stored in this browser only.
 * Mirrors the server rules in supabase/migrations so the app behaves the same
 * in demos and tests. NOT secure (everything is in the browser) — never used
 * when a real Supabase server is configured.
 */
import { jalaliMonthKey } from "@/lib/jalali";
import { calculateOrderPriceUsd } from "../extensions";
import { isValidIranPhone, normalizeIranPhone, toEnglishDigits, toPersianDigits } from "../format";
import {
  getEligibleStaffForService,
  getMonthlyBookingCount,
  intervalsOverlap,
  isStaffAvailableForSlot,
  timeToMinutes,
} from "../scheduling";
import type {
  Appointment,
  AppointmentStatus,
  PlatformSettings,
  PortfolioItem,
  PublicSalonData,
  PurchaseOrder,
  Salon,
  SalonExtensions,
  SalonWithStats,
  Service,
  Session,
  Staff,
} from "../types";
import { blobToDataUrl } from "../image";
import { buildLocalSeed, LocalDb, LocalUser } from "./localSeed";
import type {
  Backend,
  BookingInput,
  ChangeTopic,
  CreateSalonInput,
  OrderInput,
  SalonPlanPatch,
  SalonProfilePatch,
  ServiceInput,
  StaffInput,
} from "./types";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const DB_KEY = "salonyar_local_db_v1";
const SESSION_KEY = "salonyar_local_session_v1";

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

function uid(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

function randomCode(prefix: string): string {
  return `${prefix}-${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fail(message: string): never {
  throw new Error(message);
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

function cleanSlug(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
}

function cleanExtensions(ext: Partial<SalonExtensions> | undefined): SalonExtensions {
  return {
    online_booking: !!ext?.online_booking,
    quota_boost: !!ext?.quota_boost,
    customer_directory: !!ext?.customer_directory,
    smart_retention: !!ext?.smart_retention,
    reminders: !!ext?.reminders,
    portfolio: !!ext?.portfolio,
  };
}

export class LocalBackend implements Backend {
  readonly mode = "local" as const;
  private store: KeyValueStore;
  private now: () => Date;
  private listeners = new Set<(topic: ChangeTopic) => void>();
  private channel: BroadcastChannel | null = null;

  constructor(options: { store?: KeyValueStore; now?: () => Date } = {}) {
    this.store =
      options.store ??
      (typeof window !== "undefined" && window.localStorage ? window.localStorage : memoryStore());
    this.now = options.now ?? (() => new Date());
    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel("salonyar-local");
        this.channel.onmessage = (e) => this.listeners.forEach((l) => l(e.data as ChangeTopic));
      } catch {
        this.channel = null;
      }
    }
  }

  // ---------------------------------------------------------------- storage
  private load(): LocalDb {
    const raw = this.store.getItem(DB_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as LocalDb;
        if (parsed && parsed.version === 1) return parsed;
      } catch {
        /* corrupted → reseed below */
      }
    }
    const seed = buildLocalSeed(this.now());
    this.store.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  }

  private save(db: LocalDb, topic: ChangeTopic): void {
    try {
      this.store.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      fail("حافظه‌ی مرورگر پر است. چند عکس از گالری را حذف کنید.");
    }
    this.listeners.forEach((l) => l(topic));
    this.channel?.postMessage(topic);
  }

  /** Start over with fresh sample data (used by tests and the demo reset button). */
  resetSampleData(): void {
    this.store.setItem(DB_KEY, JSON.stringify(buildLocalSeed(this.now())));
    this.store.removeItem(SESSION_KEY);
  }

  private currentUser(db: LocalDb): LocalUser | null {
    const id = this.store.getItem(SESSION_KEY);
    const user = db.users.find((u) => u.id === id);
    return user && user.active ? user : null;
  }

  private isSuper(db: LocalDb): boolean {
    return this.currentUser(db)?.role === "super_admin";
  }

  private requireSuper(db: LocalDb): void {
    if (!this.isSuper(db)) fail("فقط مدیر کل پلتفرم به این بخش دسترسی دارد.");
  }

  private requireManage(db: LocalDb, salonId: string): Salon {
    const user = this.currentUser(db);
    const salon = db.salons.find((s) => s.id === salonId);
    if (!salon) fail("سالن یافت نشد.");
    if (!user || (user.role !== "super_admin" && user.salonId !== salonId)) {
      fail("شما به اطلاعات این سالن دسترسی ندارید. دوباره وارد شوید.");
    }
    return salon;
  }

  private toSession(db: LocalDb, u: LocalUser): Session {
    return {
      userId: u.id,
      role: u.role,
      salonId: u.salonId,
      salonSlug: db.salons.find((s) => s.id === u.salonId)?.slug ?? null,
      name: u.name,
      phone: u.phone,
    };
  }

  // ---------------------------------------------------------------- auth
  async signIn(phone: string, password: string): Promise<Session> {
    const db = this.load();
    const p = normalizeIranPhone(phone);
    const user = db.users.find((u) => u.phone === p && u.password === toEnglishDigits(password));
    if (!user) fail("شماره موبایل یا رمز عبور نادرست است.");
    if (!user.active) fail("حساب کاربری شما غیرفعال شده است. با مدیر پلتفرم تماس بگیرید.");
    this.store.setItem(SESSION_KEY, user.id);
    return this.toSession(db, user);
  }

  async signOut(): Promise<void> {
    this.store.removeItem(SESSION_KEY);
  }

  async getSession(): Promise<Session | null> {
    const db = this.load();
    const u = this.currentUser(db);
    return u ? this.toSession(db, u) : null;
  }

  async changeOwnPassword(newPassword: string): Promise<void> {
    const db = this.load();
    const u = this.currentUser(db);
    if (!u) fail("ابتدا وارد شوید.");
    if (newPassword.length < 6) fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
    u.password = toEnglishDigits(newPassword);
    this.save(db, "salons");
  }

  // ---------------------------------------------------------------- public
  async getPlatformSettings(): Promise<PlatformSettings> {
    return this.load().settings;
  }

  async getPublicSalon(slug: string): Promise<PublicSalonData | null> {
    const db = this.load();
    const salon = db.salons.find((s) => s.slug === slug.trim().toLowerCase());
    if (!salon) return null;
    const today = this.now();
    const from = isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
    const to = isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 62));
    return {
      salon: { ...salon, ownerPhone: "" },
      services: db.services.filter((s) => s.salonId === salon.id && s.active),
      staff: db.staff.filter((s) => s.salonId === salon.id && s.active),
      portfolio: salon.extensions.portfolio ? db.portfolio.filter((p) => p.salonId === salon.id) : [],
      busy: db.appointments
        .filter((a) => a.salonId === salon.id && a.status !== "cancelled" && a.date >= from && a.date <= to)
        .map((a, i) => ({
          ...a,
          id: `busy-${i}`,
          trackingCode: "",
          customerName: "",
          customerPhone: "",
          priceSnapshot: 0,
          notes: "",
        })),
    };
  }

  async bookAppointment(slug: string, input: BookingInput): Promise<Appointment> {
    const db = this.load();
    const salon = db.salons.find((s) => s.slug === slug);
    if (!salon || !salon.active) fail("این سالن فعال نیست.");

    const now = this.now();
    if (input.source === "notebook") {
      this.requireManage(db, salon.id);
    } else {
      if (!salon.extensions.online_booking) fail("رزرو آنلاین برای این سالن فعال نیست.");
      const [y, m, d] = input.date.split("-").map(Number);
      const start = new Date(y, m - 1, d, 0, timeToMinutes(input.time));
      if (start.getTime() <= now.getTime() + 15 * 60_000) fail("این ساعت گذشته است؛ لطفاً ساعت دیگری انتخاب کنید.");
    }

    const name = input.customerName.trim().slice(0, 80);
    if (!name || !input.serviceId || !input.date || !input.time) fail("لطفاً تمام فیلدهای ضروری را تکمیل کنید.");
    const phone = normalizeIranPhone(input.customerPhone);
    if (!isValidIranPhone(phone)) fail("شماره موبایل معتبر نیست (مثال: 09123456789).");

    const service = db.services.find((s) => s.id === input.serviceId && s.salonId === salon.id && s.active);
    if (!service) fail("خدمت انتخاب‌شده معتبر نیست.");

    const salonApts = db.appointments.filter((a) => a.salonId === salon.id);
    const max = salon.quota.maxMonthlyBookings;
    if (max > 0 && getMonthlyBookingCount(salon.id, salonApts, jalaliMonthKey(input.date)) >= max) {
      fail(`سقف نوبت ماهانه این سالن (${max} نوبت) تکمیل شده است. برای ثبت نوبت بیشتر، سهمیه باید از سیستم مادر افزایش یابد.`);
    }
    if (input.source === "online") {
      const todayIso = isoDate(now);
      const active = salonApts.filter(
        (a) => a.customerPhone === phone && a.source === "online" && (a.status === "pending" || a.status === "confirmed") && a.date >= todayIso
      ).length;
      if (active >= 3) fail("با این شماره ۳ نوبت فعال در این سالن دارید. برای نوبت بیشتر با سالن تماس بگیرید.");
    }

    const eligible = getEligibleStaffForService(service, db.staff.filter((s) => s.salonId === salon.id)).filter(
      (s) => input.staffId === "any" || s.id === input.staffId
    );
    if (eligible.length === 0) fail("این متخصص برای انجام خدمت انتخاب‌شده تعریف نشده است.");
    const chosen = eligible.find((st) =>
      isStaffAvailableForSlot({
        staff: st,
        date: input.date,
        startMinutes: timeToMinutes(input.time),
        durationMinutes: service.durationMinutes,
        appointments: salonApts,
        services: db.services,
      })
    );
    if (!chosen) fail("این ساعت خارج از ساعت کاری یا قبلاً رزرو شده است؛ لطفاً ساعت دیگری انتخاب کنید.");

    let code = randomCode("SN");
    while (db.appointments.some((a) => a.trackingCode === code)) code = randomCode("SN");

    const appointment: Appointment = {
      id: uid("apt"),
      salonId: salon.id,
      trackingCode: code,
      customerName: name,
      customerPhone: phone,
      serviceId: service.id,
      staffId: chosen.id,
      date: input.date,
      time: input.time,
      durationMinutes: service.durationMinutes,
      priceSnapshot: service.price,
      source: input.source,
      status: input.source === "notebook" ? "confirmed" : "pending",
      notes: (input.notes || "").trim().slice(0, 500),
      createdAt: now.toISOString(),
    };
    db.appointments.unshift(appointment);

    if (salon.extensions.customer_directory) {
      const existing = db.customers.find((c) => c.salonId === salon.id && c.phone === phone);
      if (existing) {
        existing.name = name;
        existing.updatedAt = now.toISOString();
      } else {
        db.customers.unshift({ id: uid("cus"), salonId: salon.id, name, phone, notes: "", createdAt: now.toISOString(), updatedAt: now.toISOString() });
      }
    }
    this.save(db, "appointments");
    return appointment;
  }

  async trackAppointments(slug: string, code: string, phone: string): Promise<Appointment[]> {
    const db = this.load();
    const salon = db.salons.find((s) => s.slug === slug);
    if (!salon) return [];
    const p = normalizeIranPhone(phone);
    const c = toEnglishDigits(code).trim().toUpperCase();
    const owns = db.appointments.some((a) => a.salonId === salon.id && a.trackingCode === c && a.customerPhone === p);
    if (!owns) return [];
    return db.appointments.filter((a) => a.salonId === salon.id && a.customerPhone === p);
  }

  async cancelAppointmentPublic(slug: string, code: string, phone: string, appointmentId: string): Promise<Appointment> {
    const list = await this.trackAppointments(slug, code, phone);
    if (list.length === 0) fail("کد رهگیری یا شماره موبایل درست نیست.");
    const db = this.load();
    const apt = db.appointments.find((a) => a.id === appointmentId && list.some((x) => x.id === a.id));
    if (!apt) fail("نوبت یافت نشد.");
    if (apt.status !== "pending" && apt.status !== "confirmed") fail("این نوبت قابل لغو نیست.");
    const [y, m, d] = apt.date.split("-").map(Number);
    if (new Date(y, m - 1, d, 0, timeToMinutes(apt.time)).getTime() <= this.now().getTime()) {
      fail("زمان این نوبت گذشته است و قابل لغو نیست.");
    }
    apt.status = "cancelled";
    this.save(db, "appointments");
    return apt;
  }

  async createOrder(input: OrderInput): Promise<PurchaseOrder> {
    const db = this.load();
    const slug = cleanSlug(input.salonSlug);
    const phone = normalizeIranPhone(input.ownerPhone);
    const ref = toEnglishDigits(input.paymentRef).replace(/\s/g, "");
    if (!input.salonName.trim() || !slug || !phone) fail("لطفاً نام سالن، آدرس اختصاصی و موبایل را تکمیل کنید.");
    if (!SLUG_RE.test(slug)) fail("آدرس اختصاصی فقط حروف انگلیسی کوچک، عدد و خط تیره (۲ تا ۴۰ حرف).");
    if (!isValidIranPhone(phone)) fail("شماره موبایل معتبر نیست (مثال: 09123456789).");
    if (ref.length < 4 || ref.length > 40) fail("برای ثبت سفارش، شماره پیگیری تراکنش واریزی الزامی است.");
    if (db.salons.some((s) => s.slug === slug) || db.orders.some((o) => o.salonSlug === slug && o.status === "pending")) {
      fail("این آدرس اختصاصی قبلاً ثبت یا رزرو شده است.");
    }
    if (db.orders.filter((o) => o.ownerPhone === phone && o.status === "pending").length >= 3) {
      fail("با این شماره ۳ سفارش در انتظار بررسی دارید. لطفاً منتظر تایید بمانید.");
    }
    const extensions = cleanExtensions(input.extensions);
    const quota = {
      maxMonthlyBookings: Math.max(0, input.quota.maxMonthlyBookings ?? 100),
      maxStaff: Math.max(0, input.quota.maxStaff ?? 2),
      maxMonthlySms: Math.max(0, input.quota.maxMonthlySms ?? 0),
    };
    const usd = calculateOrderPriceUsd(input.planId, extensions, quota);
    let code = randomCode("ORD");
    while (db.orders.some((o) => o.orderCode === code)) code = randomCode("ORD");
    const order: PurchaseOrder = {
      id: uid("ord"),
      orderCode: code,
      salonName: input.salonName.trim().slice(0, 120),
      salonSlug: slug,
      ownerPhone: phone,
      accentColor: /^#[0-9a-f]{6}$/i.test(input.accentColor) ? input.accentColor : "#18181B",
      planId: input.planId,
      extensions,
      quota,
      amountToman: usd * db.settings.usdToTomanRate,
      amountUsdSnapshot: usd,
      paymentRef: ref,
      payerCardLast4: toEnglishDigits(input.payerCardLast4).replace(/\D/g, "").slice(0, 4),
      status: "pending",
      createdAt: this.now().toISOString(),
    };
    db.orders.unshift(order);
    this.save(db, "orders");
    return order;
  }

  async trackOrder(code: string, phone: string): Promise<PurchaseOrder[]> {
    const db = this.load();
    const c = toEnglishDigits(code).trim().toUpperCase();
    const p = normalizeIranPhone(phone);
    return db.orders.filter((o) => o.orderCode === c && o.ownerPhone === p);
  }

  // ---------------------------------------------------------------- salon admin
  async getSalonDashboard(slug: string) {
    const db = this.load();
    const salon = db.salons.find((s) => s.slug === slug);
    if (!salon) return null;
    this.requireManage(db, salon.id);
    return {
      salon,
      services: db.services.filter((s) => s.salonId === salon.id),
      staff: db.staff.filter((s) => s.salonId === salon.id),
      appointments: db.appointments.filter((a) => a.salonId === salon.id),
      customers: salon.extensions.customer_directory ? db.customers.filter((c) => c.salonId === salon.id) : [],
      portfolio: db.portfolio.filter((p) => p.salonId === salon.id),
    };
  }

  async updateSalonProfile(salonId: string, patch: SalonProfilePatch): Promise<Salon> {
    const db = this.load();
    const salon = this.requireManage(db, salonId);
    if (patch.name !== undefined && patch.name.trim()) salon.name = patch.name.trim().slice(0, 120);
    if (patch.tagline !== undefined) salon.tagline = patch.tagline.trim();
    if (patch.address !== undefined) salon.address = patch.address.trim();
    if (patch.phone !== undefined) salon.phone = patch.phone.trim();
    if (patch.instagram !== undefined) salon.instagram = patch.instagram.trim().replace(/^@/, "");
    if (patch.slotIntervalMinutes !== undefined) salon.slotIntervalMinutes = Math.min(120, Math.max(15, patch.slotIntervalMinutes));
    if (patch.logoUrl !== undefined) salon.branding.logoUrl = patch.logoUrl;
    if (patch.accentColor !== undefined && /^#[0-9a-f]{6}$/i.test(patch.accentColor)) salon.branding.accentColor = patch.accentColor;
    this.save(db, "salons");
    return salon;
  }

  async setAppointmentStatus(salonId: string, appointmentId: string, status: AppointmentStatus): Promise<void> {
    const db = this.load();
    this.requireManage(db, salonId);
    const apt = db.appointments.find((a) => a.id === appointmentId && a.salonId === salonId);
    if (!apt) fail("نوبت یافت نشد.");
    if (apt.status === "cancelled" && status !== "cancelled") {
      const start = timeToMinutes(apt.time);
      const clash = db.appointments.some(
        (x) =>
          x.id !== apt.id &&
          x.status !== "cancelled" &&
          x.staffId === apt.staffId &&
          x.date === apt.date &&
          intervalsOverlap(start, apt.durationMinutes, timeToMinutes(x.time), x.durationMinutes)
      );
      if (clash) fail("این ساعت در این فاصله به نوبت دیگری داده شده؛ نوبت لغوشده را نمی‌شود برگرداند.");
      const salon = db.salons.find((s) => s.id === salonId);
      const max = salon?.quota.maxMonthlyBookings ?? 0;
      if (max > 0 && getMonthlyBookingCount(salonId, db.appointments.filter((x) => x.id !== apt.id), jalaliMonthKey(apt.date)) >= max) {
        fail(`سقف نوبت ماهانه این سالن (${toPersianDigits(max)} نوبت) پر است؛ نوبت لغوشده را نمی‌شود برگرداند.`);
      }
    }
    apt.status = status;
    this.save(db, "appointments");
  }

  private checkServiceStaff(db: LocalDb, salonId: string, staffIds: string[]): void {
    if (staffIds.some((id) => !db.staff.some((s) => s.id === id && s.salonId === salonId))) {
      fail("متخصص انتخاب‌شده متعلق به این سالن نیست.");
    }
  }

  async createService(salonId: string, input: ServiceInput): Promise<Service> {
    const db = this.load();
    this.requireManage(db, salonId);
    if (!input.name.trim()) fail("نام خدمت الزامی است.");
    this.checkServiceStaff(db, salonId, input.staffIds);
    const service: Service = {
      id: uid("srv"),
      salonId,
      name: input.name.trim(),
      category: (input.category || "عمومی").trim(),
      durationMinutes: Math.min(600, Math.max(15, Number(input.durationMinutes) || 60)),
      price: Math.max(0, Number(input.price) || 0),
      description: (input.description || "").trim(),
      staffIds: input.staffIds,
      repeatCycleDays: input.repeatCycleDays || undefined,
      active: input.active ?? true,
    };
    db.services.push(service);
    this.save(db, "catalog");
    return service;
  }

  async updateService(salonId: string, serviceId: string, patch: Partial<ServiceInput>): Promise<void> {
    const db = this.load();
    this.requireManage(db, salonId);
    const s = db.services.find((x) => x.id === serviceId && x.salonId === salonId);
    if (!s) fail("خدمت یافت نشد.");
    if (patch.staffIds) this.checkServiceStaff(db, salonId, patch.staffIds);
    Object.assign(s, {
      ...(patch.name !== undefined && patch.name.trim() ? { name: patch.name.trim() } : {}),
      ...(patch.category !== undefined ? { category: patch.category.trim() } : {}),
      ...(patch.durationMinutes !== undefined ? { durationMinutes: Math.min(600, Math.max(15, patch.durationMinutes)) } : {}),
      ...(patch.price !== undefined ? { price: Math.max(0, patch.price) } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.staffIds !== undefined ? { staffIds: patch.staffIds } : {}),
      ...(patch.repeatCycleDays !== undefined ? { repeatCycleDays: patch.repeatCycleDays || undefined } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
    });
    this.save(db, "catalog");
  }

  async deleteService(salonId: string, serviceId: string): Promise<void> {
    const db = this.load();
    this.requireManage(db, salonId);
    db.services = db.services.filter((s) => !(s.id === serviceId && s.salonId === salonId));
    this.save(db, "catalog");
  }

  private checkStaffQuota(db: LocalDb, salon: Salon, exceptId?: string): void {
    const max = salon.quota.maxStaff;
    const activeCount = db.staff.filter((s) => s.salonId === salon.id && s.active && s.id !== exceptId).length;
    if (max > 0 && activeCount >= max) {
      fail(`سقف تعداد متخصصین پلن شما (${max} نفر) تکمیل شده است. برای افزودن متخصص جدید پلن خود را ارتقا دهید.`);
    }
  }

  async createStaff(salonId: string, input: StaffInput): Promise<Staff> {
    const db = this.load();
    const salon = this.requireManage(db, salonId);
    if (!input.name.trim()) fail("نام متخصص الزامی است.");
    if (timeToMinutes(input.schedule.endTime) <= timeToMinutes(input.schedule.startTime)) {
      fail("ساعت پایان شیفت باید بعد از ساعت شروع باشد.");
    }
    this.checkStaffQuota(db, salon);
    const staff: Staff = {
      id: uid("stf"),
      salonId,
      name: input.name.trim().slice(0, 80),
      specialty: (input.specialty || "متخصص زیبایی").trim(),
      bio: (input.bio || "").trim(),
      schedule: input.schedule,
      active: true,
    };
    db.staff.push(staff);
    this.save(db, "catalog");
    return staff;
  }

  async updateStaff(salonId: string, staffId: string, patch: Partial<StaffInput>): Promise<void> {
    const db = this.load();
    const salon = this.requireManage(db, salonId);
    const st = db.staff.find((s) => s.id === staffId && s.salonId === salonId);
    if (!st) fail("متخصص یافت نشد.");
    if (patch.active === true && !st.active) this.checkStaffQuota(db, salon, st.id);
    if (patch.name !== undefined && patch.name.trim()) st.name = patch.name.trim();
    if (patch.specialty !== undefined) st.specialty = patch.specialty.trim();
    if (patch.bio !== undefined) st.bio = patch.bio.trim();
    if (patch.schedule !== undefined) st.schedule = { ...st.schedule, ...patch.schedule };
    if (patch.active !== undefined) st.active = patch.active;
    this.save(db, "catalog");
  }

  async deleteStaff(salonId: string, staffId: string): Promise<void> {
    const db = this.load();
    this.requireManage(db, salonId);
    db.staff = db.staff.filter((s) => !(s.id === staffId && s.salonId === salonId));
    db.services = db.services.map((s) =>
      s.salonId === salonId ? { ...s, staffIds: s.staffIds.filter((id) => id !== staffId) } : s
    );
    this.save(db, "catalog");
  }

  async updateCustomerNote(salonId: string, customerId: string, notes: string): Promise<void> {
    const db = this.load();
    const salon = this.requireManage(db, salonId);
    if (!salon.extensions.customer_directory) fail("بانک مشتریان برای این سالن فعال نیست.");
    const c = db.customers.find((x) => x.id === customerId && x.salonId === salonId);
    if (!c) fail("مشتری یافت نشد.");
    c.notes = notes.trim().slice(0, 2000);
    c.updatedAt = this.now().toISOString();
    this.save(db, "appointments");
  }

  async uploadSalonImage(salonId: string, image: Blob): Promise<string> {
    const db = this.load();
    this.requireManage(db, salonId);
    return blobToDataUrl(image);
  }

  async addPortfolioItem(salonId: string, item: { title: string; category: string; image: Blob }): Promise<PortfolioItem> {
    const db = this.load();
    const salon = this.requireManage(db, salonId);
    if (!salon.extensions.portfolio) fail("گالری نمونه‌کار برای سالن شما فعال نیست.");
    if (!item.title.trim()) fail("عنوان نمونه‌کار الزامی است.");
    const imageUrl = await blobToDataUrl(item.image);
    const fresh = this.load();
    const p: PortfolioItem = {
      id: uid("prt"),
      salonId,
      title: item.title.trim(),
      category: (item.category || "عمومی").trim(),
      imageUrl,
      createdAt: this.now().toISOString(),
    };
    fresh.portfolio.unshift(p);
    this.save(fresh, "catalog");
    return p;
  }

  async deletePortfolioItem(salonId: string, itemId: string): Promise<void> {
    const db = this.load();
    this.requireManage(db, salonId);
    db.portfolio = db.portfolio.filter((p) => !(p.id === itemId && p.salonId === salonId));
    this.save(db, "catalog");
  }

  // ---------------------------------------------------------------- super admin
  async updatePlatformSettings(settings: PlatformSettings): Promise<PlatformSettings> {
    const db = this.load();
    this.requireSuper(db);
    const rate = Math.round(Number(toEnglishDigits(String(settings.usdToTomanRate)).replace(/[,_\s]/g, "")));
    if (!Number.isFinite(rate) || rate < 1000) fail("لطفاً نرخ معتبر دلار به تومان وارد کنید (مثلاً 300000).");
    db.settings = { usdToTomanRate: rate, paymentCard: { ...settings.paymentCard } };
    this.save(db, "salons");
    return db.settings;
  }

  async getPlatformOverview(): Promise<SalonWithStats[]> {
    const db = this.load();
    this.requireSuper(db);
    const monthPrefix = jalaliMonthKey(isoDate(this.now()));
    return db.salons.map((salon) => {
      const owner = db.users.find((u) => u.salonId === salon.id);
      return {
        ...salon,
        owner: owner ? { userId: owner.id, name: owner.name, phone: owner.phone, active: owner.active } : null,
        stats: {
          usedThisMonth: getMonthlyBookingCount(salon.id, db.appointments, monthPrefix),
          staffCount: db.staff.filter((s) => s.salonId === salon.id && s.active).length,
          serviceCount: db.services.filter((s) => s.salonId === salon.id && s.active).length,
        },
      };
    });
  }

  async listOrders(): Promise<PurchaseOrder[]> {
    const db = this.load();
    this.requireSuper(db);
    return db.orders;
  }

  private createOwner(db: LocalDb, phoneRaw: string, password: string, salonId: string, name: string): LocalUser {
    const phone = normalizeIranPhone(phoneRaw);
    if (!isValidIranPhone(phone)) fail("شماره موبایل معتبر نیست (مثال: 09123456789).");
    if (password.length < 6) fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
    if (db.users.some((u) => u.phone === phone)) fail("این شماره موبایل قبلاً برای یک حساب ثبت شده است.");
    const user: LocalUser = { id: uid("usr"), phone, password: toEnglishDigits(password), role: "salon_admin", salonId, name, active: true };
    db.users.push(user);
    return user;
  }

  private insertSalon(db: LocalDb, input: { name: string; slug: string; ownerPhone: string; planId: Salon["planId"]; extensions: SalonExtensions; quota: Salon["quota"]; accentColor: string }): Salon {
    const slug = cleanSlug(input.slug);
    if (!input.name.trim() || !slug) fail("نام سالن و آدرس اختصاصی (slug) الزامی است.");
    if (!SLUG_RE.test(slug)) fail("آدرس اختصاصی فقط حروف انگلیسی کوچک، عدد و خط تیره (۲ تا ۴۰ حرف).");
    if (db.salons.some((s) => s.slug === slug)) fail("این آدرس اختصاصی (slug) قبلاً ثبت شده است.");
    const phone = normalizeIranPhone(input.ownerPhone);
    const salon: Salon = {
      id: uid("sal"),
      slug,
      name: input.name.trim().slice(0, 120),
      tagline: "زیبایی و نظم در کنار هم",
      address: "",
      phone,
      instagram: "",
      ownerPhone: phone,
      planId: input.planId,
      active: true,
      branding: { logoUrl: "", accentColor: /^#[0-9a-f]{6}$/i.test(input.accentColor) ? input.accentColor : "#18181B" },
      extensions: cleanExtensions(input.extensions),
      quota: { ...input.quota },
      slotIntervalMinutes: 30,
      createdAt: this.now().toISOString(),
    };
    db.salons.unshift(salon);
    return salon;
  }

  async createSalon(input: CreateSalonInput): Promise<{ salonId: string; slug: string }> {
    const db = this.load();
    this.requireSuper(db);
    // validate the owner first so nothing half-made is saved on error
    const phone = normalizeIranPhone(input.ownerPhone);
    if (!isValidIranPhone(phone)) fail("شماره موبایل معتبر نیست (مثال: 09123456789).");
    if (db.users.some((u) => u.phone === phone)) fail("این شماره موبایل قبلاً برای یک حساب ثبت شده است.");
    if (input.ownerPassword.length < 6) fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
    const salon = this.insertSalon(db, input);
    this.createOwner(db, phone, input.ownerPassword, salon.id, input.ownerName?.trim() || `مدیر ${salon.name}`);
    if (input.logo) salon.branding.logoUrl = await blobToDataUrl(input.logo);
    this.save(db, "salons");
    return { salonId: salon.id, slug: salon.slug };
  }

  async reviewOrder(orderId: string, action: "approve" | "reject", ownerPassword?: string): Promise<PurchaseOrder> {
    const db = this.load();
    this.requireSuper(db);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) fail("سفارش یافت نشد.");
    if (order.status !== "pending") fail("این سفارش قبلاً بررسی شده است.");
    if (action === "reject") {
      order.status = "rejected";
    } else {
      if (!ownerPassword || ownerPassword.length < 6) fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
      if (db.users.some((u) => u.phone === order.ownerPhone)) fail("این شماره موبایل قبلاً برای یک حساب ثبت شده است.");
      const salon = this.insertSalon(db, { ...order, name: order.salonName, slug: order.salonSlug });
      this.createOwner(db, order.ownerPhone, ownerPassword, salon.id, `مدیر ${salon.name}`);
      order.status = "approved";
      order.salonId = salon.id;
    }
    order.reviewedAt = this.now().toISOString();
    this.save(db, "orders");
    return order;
  }

  async updateSalonPlan(salonId: string, patch: SalonPlanPatch): Promise<void> {
    const db = this.load();
    this.requireSuper(db);
    const salon = db.salons.find((s) => s.id === salonId);
    if (!salon) fail("سالن یافت نشد.");
    if (patch.planId) salon.planId = patch.planId;
    if (patch.extensions) salon.extensions = { ...salon.extensions, ...patch.extensions };
    if (patch.quota) salon.quota = { ...salon.quota, ...patch.quota };
    if (patch.active !== undefined) salon.active = patch.active;
    this.save(db, "salons");
  }

  async deleteSalon(salonId: string): Promise<void> {
    const db = this.load();
    this.requireSuper(db);
    db.salons = db.salons.filter((s) => s.id !== salonId);
    db.services = db.services.filter((s) => s.salonId !== salonId);
    db.staff = db.staff.filter((s) => s.salonId !== salonId);
    db.appointments = db.appointments.filter((a) => a.salonId !== salonId);
    db.customers = db.customers.filter((c) => c.salonId !== salonId);
    db.portfolio = db.portfolio.filter((p) => p.salonId !== salonId);
    db.users = db.users.filter((u) => u.salonId !== salonId);
    this.save(db, "salons");
  }

  async setUserPassword(userId: string, password: string): Promise<void> {
    const db = this.load();
    this.requireSuper(db);
    if (password.length < 6) fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
    const u = db.users.find((x) => x.id === userId);
    if (!u) fail("کاربر یافت نشد.");
    u.password = toEnglishDigits(password);
    this.save(db, "salons");
  }

  async setUserActive(userId: string, active: boolean): Promise<void> {
    const db = this.load();
    this.requireSuper(db);
    if (this.currentUser(db)?.id === userId && !active) fail("نمی‌توانید حساب خودتان را غیرفعال کنید.");
    const u = db.users.find((x) => x.id === userId);
    if (!u) fail("کاربر یافت نشد.");
    u.active = active;
    this.save(db, "salons");
  }

  async listErrorReports() {
    const db = this.load();
    this.requireSuper(db);
    return db.errors;
  }

  async clearErrorReports(): Promise<void> {
    const db = this.load();
    this.requireSuper(db);
    db.errors = [];
    this.save(db, "salons");
  }

  async exportBackup(): Promise<unknown> {
    const db = this.load();
    const user = this.currentUser(db);
    if (!user) fail("ابتدا وارد شوید.");
    const exportedAt = this.now().toISOString();
    if (user.role === "super_admin") {
      const { users, ...rest } = db;
      return { app: "salonyar", scope: "platform", exportedAt, ...rest, users: users.map(({ password: _pw, ...u }) => u) };
    }
    const sid = user.salonId;
    return {
      app: "salonyar",
      scope: "salon",
      exportedAt,
      salons: db.salons.filter((s) => s.id === sid),
      staff: db.staff.filter((s) => s.salonId === sid),
      services: db.services.filter((s) => s.salonId === sid),
      appointments: db.appointments.filter((a) => a.salonId === sid),
      customers: db.customers.filter((c) => c.salonId === sid),
      portfolio: db.portfolio.filter((p) => p.salonId === sid),
    };
  }

  // ---------------------------------------------------------------- infrastructure
  async getSchemaVersion(): Promise<number | null> {
    return null; // not applicable without a server
  }

  subscribe(topic: ChangeTopic, _salonId: string | null, onChange: () => void): () => void {
    const listener = (t: ChangeTopic) => {
      if (t === topic) onChange();
    };
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async reportError(context: string, message: string, details?: Record<string, unknown>): Promise<void> {
    try {
      const db = this.load();
      db.errors.unshift({
        id: uid("err"),
        createdAt: this.now().toISOString(),
        context: context.slice(0, 80),
        message: message.slice(0, 2000),
        page: typeof location !== "undefined" ? location.pathname : null,
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 400) : null,
        appVersion: details?.appVersion ? String(details.appVersion) : null,
      });
      db.errors = db.errors.slice(0, 100);
      this.store.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      /* never throw from the error reporter */
    }
  }
}
