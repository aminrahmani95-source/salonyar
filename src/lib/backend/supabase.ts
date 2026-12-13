/**
 * Real server backend (Supabase). Every permission is enforced on the server
 * by RLS and the SQL functions in supabase/migrations — the checks here are
 * only for friendlier messages.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizeIranPhone, toEnglishDigits } from "../format";
import type {
  Appointment,
  AppointmentStatus,
  ClientErrorReport,
  CustomerRecord,
  PlatformSettings,
  PortfolioItem,
  PublicSalonData,
  PurchaseOrder,
  Salon,
  SalonDashboardData,
  SalonWithStats,
  Service,
  Session,
  Staff,
} from "../types";
import { APP_VERSION, MEDIA_BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import { toPersianError } from "./errors";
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

type Row = Record<string, unknown>;

const str = (v: unknown, d = ""): string => (v === null || v === undefined ? d : String(v));
const num = (v: unknown, d = 0): number => (v === null || v === undefined || v === "" ? d : Number(v));
const hhmm = (v: unknown): string => str(v).slice(0, 5);

export function phoneToEmail(phone: string): string {
  return `${normalizeIranPhone(phone)}@salonyar.ir`;
}

// ------------------------------------------------------------------ row mappers
export function mapSalon(r: Row): Salon {
  return {
    id: str(r.id),
    slug: str(r.slug),
    name: str(r.name),
    tagline: str(r.tagline),
    address: str(r.address),
    phone: str(r.phone),
    instagram: str(r.instagram),
    ownerPhone: str(r.owner_phone),
    planId: str(r.plan_id, "starter") as Salon["planId"],
    active: Boolean(r.active),
    branding: { logoUrl: str(r.logo_url), accentColor: str(r.accent_color, "#18181B") },
    extensions: {
      online_booking: false,
      quota_boost: false,
      customer_directory: false,
      smart_retention: false,
      reminders: false,
      portfolio: false,
      ...((r.extensions as Partial<Salon["extensions"]>) || {}),
    },
    quota: { maxMonthlyBookings: 100, maxStaff: 2, maxMonthlySms: 0, ...((r.quota as Partial<Salon["quota"]>) || {}) },
    slotIntervalMinutes: num(r.slot_interval_minutes, 30),
    createdAt: str(r.created_at),
  };
}

export function mapService(r: Row): Service {
  return {
    id: str(r.id),
    salonId: str(r.salon_id),
    name: str(r.name),
    category: str(r.category),
    durationMinutes: num(r.duration_minutes, 60),
    price: num(r.price),
    description: str(r.description),
    staffIds: ((r.staff_ids as string[]) || []).map(String),
    repeatCycleDays: r.repeat_cycle_days === null || r.repeat_cycle_days === undefined ? undefined : num(r.repeat_cycle_days),
    active: Boolean(r.active),
  };
}

export function mapStaff(r: Row): Staff {
  return {
    id: str(r.id),
    salonId: str(r.salon_id),
    name: str(r.name),
    specialty: str(r.specialty),
    bio: str(r.bio),
    schedule: {
      workDays: ((r.work_days as number[]) || []).map(Number),
      startTime: hhmm(r.start_time),
      endTime: hhmm(r.end_time),
    },
    active: Boolean(r.active),
  };
}

export function mapAppointment(r: Row): Appointment {
  return {
    id: str(r.id),
    salonId: str(r.salon_id),
    trackingCode: str(r.tracking_code),
    customerName: str(r.customer_name),
    customerPhone: str(r.customer_phone),
    serviceId: str(r.service_id),
    staffId: str(r.staff_id),
    date: str(r.appt_date),
    time: hhmm(r.appt_time),
    durationMinutes: num(r.duration_minutes, 60),
    priceSnapshot: num(r.price_snapshot),
    source: str(r.source, "online") as Appointment["source"],
    status: str(r.status, "pending") as AppointmentStatus,
    notes: str(r.notes),
    createdAt: str(r.created_at),
  };
}

function mapCustomer(r: Row): CustomerRecord {
  return {
    id: str(r.id),
    salonId: str(r.salon_id),
    name: str(r.name),
    phone: str(r.phone),
    notes: str(r.notes),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  };
}

function mapPortfolio(r: Row): PortfolioItem {
  return {
    id: str(r.id),
    salonId: str(r.salon_id),
    title: str(r.title),
    category: str(r.category),
    imageUrl: str(r.image_url),
    createdAt: str(r.created_at),
  };
}

export function mapOrder(r: Row): PurchaseOrder {
  return {
    id: str(r.id),
    orderCode: str(r.order_code),
    salonName: str(r.salon_name),
    salonSlug: str(r.salon_slug),
    ownerPhone: str(r.owner_phone),
    accentColor: str(r.accent_color, "#18181B"),
    planId: str(r.plan_id) as PurchaseOrder["planId"],
    extensions: r.extensions as PurchaseOrder["extensions"],
    quota: r.quota as PurchaseOrder["quota"],
    amountToman: num(r.amount_toman),
    amountUsdSnapshot: num(r.amount_usd_snapshot),
    paymentRef: str(r.payment_ref),
    payerCardLast4: str(r.payer_card_last4),
    status: str(r.status) as PurchaseOrder["status"],
    salonId: r.salon_id ? str(r.salon_id) : null,
    createdAt: str(r.created_at),
    reviewedAt: r.reviewed_at ? str(r.reviewed_at) : undefined,
  };
}

function serviceRow(input: Partial<ServiceInput>): Row {
  const row: Row = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.category !== undefined) row.category = input.category.trim() || "عمومی";
  if (input.durationMinutes !== undefined) row.duration_minutes = Math.min(600, Math.max(15, Number(input.durationMinutes) || 60));
  if (input.price !== undefined) row.price = Math.max(0, Math.round(Number(input.price) || 0));
  if (input.description !== undefined) row.description = input.description.trim();
  if (input.staffIds !== undefined) row.staff_ids = input.staffIds;
  if (input.repeatCycleDays !== undefined) row.repeat_cycle_days = input.repeatCycleDays || null;
  if (input.active !== undefined) row.active = input.active;
  return row;
}

function staffRow(input: Partial<StaffInput>): Row {
  const row: Row = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.specialty !== undefined) row.specialty = input.specialty.trim();
  if (input.bio !== undefined) row.bio = input.bio.trim();
  if (input.schedule !== undefined) {
    row.work_days = input.schedule.workDays;
    row.start_time = input.schedule.startTime;
    row.end_time = input.schedule.endTime;
  }
  if (input.active !== undefined) row.active = input.active;
  return row;
}

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Abort requests that hang (bad mobile connections) so the UI can say so. */
function fetchWithTimeout(ms: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    const outer = init?.signal;
    if (outer) outer.addEventListener("abort", () => controller.abort(), { once: true });
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };
}

export class SupabaseBackend implements Backend {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;
  private sessionCache: Session | null = null;

  constructor(url = SUPABASE_URL, key = SUPABASE_ANON_KEY) {
    this.client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      global: { fetch: fetchWithTimeout(20_000) },
    });
    this.client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") this.sessionCache = null;
    });
  }

  /** Runs a Supabase call and converts any error into a Persian message. */
  private async run<T>(fn: () => PromiseLike<{ data: T; error: unknown }>): Promise<T> {
    let result: { data: T; error: unknown };
    try {
      result = await fn();
    } catch (err) {
      throw toPersianError(err);
    }
    if (result.error) throw toPersianError(result.error);
    return result.data;
  }

  private rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    return this.run(() => this.client.rpc(name, args) as unknown as PromiseLike<{ data: T; error: unknown }>);
  }

  // ---------------------------------------------------------------- auth
  private async loadProfile(userId: string): Promise<Session | null> {
    const profile = await this.run(() =>
      this.client.from("profiles").select("id, role, salon_id, full_name, phone, active").eq("id", userId).maybeSingle()
    );
    if (!profile || !profile.active) return null;
    let salonSlug: string | null = null;
    if (profile.salon_id) {
      const salon = await this.run(() => this.client.from("salons").select("slug").eq("id", profile.salon_id).maybeSingle());
      salonSlug = salon?.slug ?? null;
    }
    return {
      userId: profile.id,
      role: profile.role,
      salonId: profile.salon_id,
      salonSlug,
      name: profile.full_name,
      phone: profile.phone,
    };
  }

  async signIn(phone: string, password: string): Promise<Session> {
    const { data, error } = await this.client.auth
      .signInWithPassword({ email: phoneToEmail(phone), password: toEnglishDigits(password) })
      .catch((err) => ({ data: { user: null }, error: err }));
    if (error || !data.user) {
      const pe = toPersianError(error);
      if (pe.message.includes("اینترنت")) throw pe;
      if (/banned/i.test(String((error as { message?: string })?.message))) {
        throw new Error("حساب کاربری شما غیرفعال شده است. با مدیر پلتفرم تماس بگیرید.");
      }
      throw new Error("شماره موبایل یا رمز عبور نادرست است.");
    }
    const session = await this.loadProfile(data.user.id);
    if (!session) {
      await this.client.auth.signOut();
      throw new Error("حساب شما فعال نیست یا هنوز به سالنی وصل نشده است. با مدیر پلتفرم تماس بگیرید.");
    }
    this.sessionCache = session;
    return session;
  }

  async signOut(): Promise<void> {
    this.sessionCache = null;
    await this.client.auth.signOut().catch(() => undefined);
  }

  async getSession(): Promise<Session | null> {
    const { data } = await this.client.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      this.sessionCache = null;
      return null;
    }
    if (this.sessionCache?.userId === user.id) return this.sessionCache;
    try {
      this.sessionCache = await this.loadProfile(user.id);
    } catch (err) {
      throw toPersianError(err);
    }
    if (!this.sessionCache) await this.client.auth.signOut();
    return this.sessionCache;
  }

  async changeOwnPassword(newPassword: string): Promise<void> {
    if (newPassword.length < 6) throw new Error("رمز عبور باید حداقل ۶ کاراکتر باشد.");
    await this.run<unknown>(
      () => this.client.auth.updateUser({ password: toEnglishDigits(newPassword) }) as PromiseLike<{ data: unknown; error: unknown }>
    );
  }

  // ---------------------------------------------------------------- public
  async getPlatformSettings(): Promise<PlatformSettings> {
    const r = await this.run(() => this.client.from("platform_settings").select("*").eq("id", 1).maybeSingle());
    return {
      usdToTomanRate: num(r?.usd_to_toman_rate, 300000),
      paymentCard: {
        cardNumber: str(r?.payment_card_number),
        holderName: str(r?.payment_card_holder),
        bankName: str(r?.payment_bank_name),
      },
    };
  }

  async getPublicSalon(slug: string): Promise<PublicSalonData | null> {
    return this.rpc<PublicSalonData | null>("get_public_salon", { p_slug: slug });
  }

  async bookAppointment(slug: string, input: BookingInput): Promise<Appointment> {
    return this.rpc<Appointment>("book_appointment", {
      p_slug: slug,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_service_id: input.serviceId,
      p_staff_id: input.staffId,
      p_date: input.date,
      p_time: input.time,
      p_notes: input.notes || "",
      p_source: input.source,
    });
  }

  async trackAppointments(slug: string, code: string, phone: string): Promise<Appointment[]> {
    return this.rpc<Appointment[]>("track_appointments", { p_slug: slug, p_code: code, p_phone: phone });
  }

  async cancelAppointmentPublic(slug: string, code: string, phone: string, appointmentId: string): Promise<Appointment> {
    return this.rpc<Appointment>("cancel_appointment_public", {
      p_slug: slug,
      p_code: code,
      p_phone: phone,
      p_appointment_id: appointmentId,
    });
  }

  async createOrder(input: OrderInput): Promise<PurchaseOrder> {
    return this.rpc<PurchaseOrder>("create_order", {
      p_salon_name: input.salonName,
      p_salon_slug: input.salonSlug,
      p_owner_phone: input.ownerPhone,
      p_accent_color: input.accentColor,
      p_plan_id: input.planId,
      p_extensions: input.extensions,
      p_quota: input.quota,
      p_payment_ref: input.paymentRef,
      p_payer_card_last4: input.payerCardLast4,
    });
  }

  async trackOrder(code: string, phone: string): Promise<PurchaseOrder[]> {
    return this.rpc<PurchaseOrder[]>("track_order", { p_code: code, p_phone: phone });
  }

  // ---------------------------------------------------------------- salon admin
  async getSalonDashboard(slug: string): Promise<SalonDashboardData | null> {
    const salonRow = await this.run(() => this.client.from("salons").select("*").eq("slug", slug).maybeSingle());
    if (!salonRow) return null;
    const salon = mapSalon(salonRow);
    const id = salon.id;
    const [services, staff, appointments, customers, portfolio] = await Promise.all([
      this.run(() => this.client.from("services").select("*").eq("salon_id", id).order("created_at")),
      this.run(() => this.client.from("staff").select("*").eq("salon_id", id).order("created_at")),
      this.run(() =>
        this.client.from("appointments").select("*").eq("salon_id", id)
          .order("appt_date", { ascending: false }).order("appt_time", { ascending: false }).limit(2000)
      ),
      salon.extensions.customer_directory
        ? this.run(() => this.client.from("customers").select("*").eq("salon_id", id).order("updated_at", { ascending: false }))
        : Promise.resolve([]),
      this.run(() => this.client.from("portfolio").select("*").eq("salon_id", id).order("created_at", { ascending: false })),
    ]);
    return {
      salon,
      services: (services as Row[]).map(mapService),
      staff: (staff as Row[]).map(mapStaff),
      appointments: (appointments as Row[]).map(mapAppointment),
      customers: (customers as Row[]).map(mapCustomer),
      portfolio: (portfolio as Row[]).map(mapPortfolio),
    };
  }

  async updateSalonProfile(salonId: string, patch: SalonProfilePatch): Promise<Salon> {
    const row: Row = {};
    if (patch.name !== undefined && patch.name.trim()) row.name = patch.name.trim();
    if (patch.tagline !== undefined) row.tagline = patch.tagline.trim();
    if (patch.address !== undefined) row.address = patch.address.trim();
    if (patch.phone !== undefined) row.phone = patch.phone.trim();
    if (patch.instagram !== undefined) row.instagram = patch.instagram.trim().replace(/^@/, "");
    if (patch.slotIntervalMinutes !== undefined) row.slot_interval_minutes = patch.slotIntervalMinutes;
    if (patch.logoUrl !== undefined) row.logo_url = patch.logoUrl;
    if (patch.accentColor !== undefined) row.accent_color = patch.accentColor;
    const r = await this.run(() => this.client.from("salons").update(row).eq("id", salonId).select("*").maybeSingle());
    if (!r) throw new Error("شما به اطلاعات این سالن دسترسی ندارید.");
    return mapSalon(r);
  }

  /** Update that must hit exactly one row; RLS silently matching nothing becomes a clear error. */
  private async updateOne(table: string, id: string, salonId: string, row: Row, notFound: string): Promise<void> {
    const r = await this.run(() =>
      this.client.from(table).update(row).eq("id", id).eq("salon_id", salonId).select("id")
    );
    if (!r || (r as Row[]).length === 0) throw new Error(notFound);
  }

  async setAppointmentStatus(salonId: string, appointmentId: string, status: AppointmentStatus): Promise<void> {
    await this.updateOne("appointments", appointmentId, salonId, { status }, "نوبت یافت نشد یا دسترسی ندارید.");
  }

  async createService(salonId: string, input: ServiceInput): Promise<Service> {
    if (!input.name.trim()) throw new Error("نام خدمت الزامی است.");
    const r = await this.run(() =>
      this.client.from("services").insert({ salon_id: salonId, ...serviceRow(input) }).select("*").single()
    );
    return mapService(r);
  }

  async updateService(salonId: string, serviceId: string, patch: Partial<ServiceInput>): Promise<void> {
    await this.updateOne("services", serviceId, salonId, serviceRow(patch), "خدمت یافت نشد.");
  }

  async deleteService(salonId: string, serviceId: string): Promise<void> {
    await this.run(() => this.client.from("services").delete().eq("id", serviceId).eq("salon_id", salonId));
  }

  async createStaff(salonId: string, input: StaffInput): Promise<Staff> {
    if (!input.name.trim()) throw new Error("نام متخصص الزامی است.");
    if (input.schedule.endTime <= input.schedule.startTime) throw new Error("ساعت پایان شیفت باید بعد از ساعت شروع باشد.");
    const r = await this.run(() =>
      this.client.from("staff").insert({ salon_id: salonId, ...staffRow({ ...input, specialty: input.specialty || "متخصص زیبایی" }) }).select("*").single()
    );
    return mapStaff(r);
  }

  async updateStaff(salonId: string, staffId: string, patch: Partial<StaffInput>): Promise<void> {
    await this.updateOne("staff", staffId, salonId, staffRow(patch), "متخصص یافت نشد.");
  }

  async deleteStaff(salonId: string, staffId: string): Promise<void> {
    await this.run(() => this.client.from("staff").delete().eq("id", staffId).eq("salon_id", salonId));
  }

  async updateCustomerNote(salonId: string, customerId: string, notes: string): Promise<void> {
    await this.updateOne("customers", customerId, salonId, { notes: notes.trim() }, "مشتری یافت نشد.");
  }

  async uploadSalonImage(salonId: string, image: Blob, kind: "logo" | "portfolio"): Promise<string> {
    const ext = image.type === "image/png" ? "png" : image.type === "image/jpeg" ? "jpg" : "webp";
    const path = `${salonId}/${kind}-${randomId()}.${ext}`;
    await this.run(() =>
      this.client.storage.from(MEDIA_BUCKET).upload(path, image, {
        contentType: image.type || "image/webp",
        cacheControl: "31536000",
        upsert: false,
      })
    );
    return this.client.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async addPortfolioItem(salonId: string, item: { title: string; category: string; image: Blob }): Promise<PortfolioItem> {
    if (!item.title.trim()) throw new Error("عنوان نمونه‌کار الزامی است.");
    const url = await this.uploadSalonImage(salonId, item.image, "portfolio");
    const r = await this.run(() =>
      this.client
        .from("portfolio")
        .insert({ salon_id: salonId, title: item.title.trim(), category: item.category.trim() || "عمومی", image_url: url })
        .select("*")
        .single()
    );
    return mapPortfolio(r);
  }

  async deletePortfolioItem(salonId: string, itemId: string): Promise<void> {
    const rows = await this.run(() =>
      this.client.from("portfolio").delete().eq("id", itemId).eq("salon_id", salonId).select("image_url")
    );
    // remove the photo file too (best effort; the gallery row is already gone)
    const url = str((rows as Row[])?.[0]?.image_url);
    const marker = `/${MEDIA_BUCKET}/`;
    if (url.includes(marker)) {
      const path = decodeURIComponent(url.slice(url.indexOf(marker) + marker.length));
      await this.client.storage.from(MEDIA_BUCKET).remove([path]).catch(() => undefined);
    }
  }

  // ---------------------------------------------------------------- super admin
  async updatePlatformSettings(settings: PlatformSettings): Promise<PlatformSettings> {
    const rate = Math.round(Number(toEnglishDigits(String(settings.usdToTomanRate)).replace(/[,_\s]/g, "")));
    if (!Number.isFinite(rate) || rate < 1000) throw new Error("لطفاً نرخ معتبر دلار به تومان وارد کنید (مثلاً 300000).");
    const r = await this.run(() =>
      this.client
        .from("platform_settings")
        .update({
          usd_to_toman_rate: rate,
          payment_card_number: settings.paymentCard.cardNumber.trim(),
          payment_card_holder: settings.paymentCard.holderName.trim(),
          payment_bank_name: settings.paymentCard.bankName.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("id")
    );
    if (!r || (r as Row[]).length === 0) throw new Error("فقط مدیر کل می‌تواند تنظیمات مالی را تغییر دهد.");
    return this.getPlatformSettings();
  }

  async getPlatformOverview(): Promise<SalonWithStats[]> {
    return this.rpc<SalonWithStats[]>("admin_platform_overview");
  }

  async listOrders(): Promise<PurchaseOrder[]> {
    const rows = await this.run(() => this.client.from("orders").select("*").order("created_at", { ascending: false }).limit(500));
    return (rows as Row[]).map(mapOrder);
  }

  async createSalon(input: CreateSalonInput): Promise<{ salonId: string; slug: string }> {
    const res = await this.rpc<{ salonId: string; slug: string }>("admin_create_salon", {
      p_name: input.name,
      p_slug: input.slug,
      p_owner_phone: input.ownerPhone,
      p_owner_password: toEnglishDigits(input.ownerPassword),
      p_owner_name: input.ownerName || "",
      p_plan_id: input.planId,
      p_extensions: input.extensions,
      p_quota: input.quota,
      p_accent_color: input.accentColor,
      p_logo_url: "",
    });
    if (input.logo) {
      try {
        const url = await this.uploadSalonImage(res.salonId, input.logo, "logo");
        await this.run(() => this.client.from("salons").update({ logo_url: url }).eq("id", res.salonId));
      } catch {
        /* the salon exists; the logo can be added again from its settings */
      }
    }
    return res;
  }

  async reviewOrder(orderId: string, action: "approve" | "reject", ownerPassword?: string): Promise<PurchaseOrder> {
    return this.rpc<PurchaseOrder>("admin_review_order", {
      p_order_id: orderId,
      p_action: action,
      p_owner_password: ownerPassword ? toEnglishDigits(ownerPassword) : null,
    });
  }

  async updateSalonPlan(salonId: string, patch: SalonPlanPatch): Promise<void> {
    await this.rpc("admin_update_salon_plan", {
      p_salon_id: salonId,
      p_plan_id: patch.planId ?? null,
      p_extensions: patch.extensions ?? null,
      p_quota: patch.quota ?? null,
      p_active: patch.active ?? null,
    });
  }

  async deleteSalon(salonId: string): Promise<void> {
    await this.rpc("admin_delete_salon", { p_salon_id: salonId });
  }

  async setUserPassword(userId: string, password: string): Promise<void> {
    await this.rpc("admin_set_user_password", { p_user_id: userId, p_password: toEnglishDigits(password) });
  }

  async setUserActive(userId: string, active: boolean): Promise<void> {
    await this.rpc("admin_set_user_active", { p_user_id: userId, p_active: active });
  }

  async listErrorReports(): Promise<ClientErrorReport[]> {
    const rows = await this.run(() =>
      this.client.from("client_error_reports").select("*").order("created_at", { ascending: false }).limit(200)
    );
    return (rows as Row[]).map((r) => ({
      id: str(r.id),
      createdAt: str(r.created_at),
      context: str(r.context),
      message: str(r.message),
      page: r.page ? str(r.page) : null,
      salonSlug: r.salon_slug ? str(r.salon_slug) : null,
      userAgent: r.user_agent ? str(r.user_agent) : null,
      appVersion: r.app_version ? str(r.app_version) : null,
    }));
  }

  async clearErrorReports(): Promise<void> {
    await this.run(() => this.client.from("client_error_reports").delete().lte("created_at", new Date().toISOString()));
  }

  async exportBackup(): Promise<unknown> {
    return this.rpc("export_backup");
  }

  // ---------------------------------------------------------------- infrastructure
  async getSchemaVersion(): Promise<number | null> {
    const { data, error } = await this.client.rpc("salonyar_schema_version").then(
      (r) => r,
      (err) => ({ data: null, error: err })
    );
    if (error) {
      const code = String((error as { code?: string }).code ?? "");
      if (["PGRST202", "42883", "PGRST205"].includes(code) || (error as { status?: number }).status === 404) return null;
      throw toPersianError(error);
    }
    return Number(data) || null;
  }

  subscribe(topic: ChangeTopic, salonId: string | null, onChange: () => void): () => void {
    const tables: Record<ChangeTopic, string[]> = {
      appointments: ["appointments"],
      orders: ["orders"],
      salons: ["salons"],
      catalog: ["services", "staff"],
    };
    const channel = this.client.channel(`salonyar-${topic}-${salonId ?? "all"}-${randomId().slice(0, 6)}`);
    for (const table of tables[topic]) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(salonId && table !== "salons" ? { filter: `salon_id=eq.${salonId}` } : {}),
          ...(salonId && table === "salons" ? { filter: `id=eq.${salonId}` } : {}),
        },
        () => onChange()
      );
    }
    channel.subscribe();
    return () => {
      void this.client.removeChannel(channel);
    };
  }

  async reportError(context: string, message: string, details: Record<string, unknown> = {}): Promise<void> {
    try {
      const slugMatch = typeof location !== "undefined" ? /[?&]n=([a-z0-9-]+)/.exec(location.search) : null;
      await this.client.rpc("report_client_error", {
        p_context: context.slice(0, 80),
        p_message: message.slice(0, 2000),
        p_details: details,
        p_app_version: APP_VERSION,
        p_user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 400) : null,
        p_page: typeof location !== "undefined" ? location.pathname.slice(0, 300) : null,
        p_salon_slug: slugMatch?.[1] ?? null,
      });
    } catch {
      /* never throw from the error reporter */
    }
  }
}
