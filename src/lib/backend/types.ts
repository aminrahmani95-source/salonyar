import type {
  Appointment,
  AppointmentStatus,
  BookingSource,
  ClientErrorReport,
  CustomerRecord,
  PlanId,
  PlatformSettings,
  PortfolioItem,
  PublicSalonData,
  PurchaseOrder,
  Salon,
  SalonDashboardData,
  SalonExtensions,
  SalonQuota,
  SalonWithStats,
  Service,
  Session,
  Staff,
  StaffSchedule,
} from "../types";

export interface BookingInput {
  customerName: string;
  customerPhone: string;
  serviceId: string;
  staffId: string; // staff id or "any"
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  source: BookingSource;
}

export interface OrderInput {
  salonName: string;
  salonSlug: string;
  ownerPhone: string;
  accentColor: string;
  planId: PlanId;
  extensions: SalonExtensions;
  quota: SalonQuota;
  paymentRef: string;
  payerCardLast4: string;
}

export interface CreateSalonInput {
  name: string;
  slug: string;
  ownerPhone: string;
  ownerPassword: string;
  ownerName?: string;
  planId: PlanId;
  extensions: SalonExtensions;
  quota: SalonQuota;
  accentColor: string;
  logo?: Blob | null;
}

export interface ServiceInput {
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
  description?: string;
  staffIds: string[];
  repeatCycleDays?: number;
  active?: boolean;
}

export interface StaffInput {
  name: string;
  specialty: string;
  bio?: string;
  schedule: StaffSchedule;
  active?: boolean;
}

export interface SalonProfilePatch {
  name?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  instagram?: string;
  slotIntervalMinutes?: number;
  logoUrl?: string;
  accentColor?: string;
}

export interface SalonPlanPatch {
  planId?: PlanId;
  extensions?: Partial<SalonExtensions>;
  quota?: Partial<SalonQuota>;
  active?: boolean;
}

export type ChangeTopic = "appointments" | "orders" | "salons" | "catalog";

/**
 * Everything the screens need from the server. Two implementations:
 * SupabaseBackend (real server) and LocalBackend (sample data in the browser).
 * Every method throws an Error with a Persian, user-readable message.
 */
export interface Backend {
  readonly mode: "supabase" | "local";

  // --- sign-in ---
  signIn(phone: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  getSession(): Promise<Session | null>;
  changeOwnPassword(newPassword: string): Promise<void>;

  // --- public (no sign-in) ---
  getPlatformSettings(): Promise<PlatformSettings>;
  getPublicSalon(slug: string): Promise<PublicSalonData | null>;
  bookAppointment(slug: string, input: BookingInput): Promise<Appointment>;
  trackAppointments(slug: string, code: string, phone: string): Promise<Appointment[]>;
  cancelAppointmentPublic(slug: string, code: string, phone: string, appointmentId: string): Promise<Appointment>;
  createOrder(input: OrderInput): Promise<PurchaseOrder>;
  trackOrder(code: string, phone: string): Promise<PurchaseOrder[]>;

  // --- salon admin (own salon) / super admin ---
  getSalonDashboard(slug: string): Promise<SalonDashboardData | null>;
  updateSalonProfile(salonId: string, patch: SalonProfilePatch): Promise<Salon>;
  setAppointmentStatus(salonId: string, appointmentId: string, status: AppointmentStatus): Promise<void>;
  createService(salonId: string, input: ServiceInput): Promise<Service>;
  updateService(salonId: string, serviceId: string, patch: Partial<ServiceInput>): Promise<void>;
  deleteService(salonId: string, serviceId: string): Promise<void>;
  createStaff(salonId: string, input: StaffInput): Promise<Staff>;
  updateStaff(salonId: string, staffId: string, patch: Partial<StaffInput>): Promise<void>;
  deleteStaff(salonId: string, staffId: string): Promise<void>;
  updateCustomerNote(salonId: string, customerId: string, notes: string): Promise<void>;
  addPortfolioItem(salonId: string, item: { title: string; category: string; image: Blob }): Promise<PortfolioItem>;
  deletePortfolioItem(salonId: string, itemId: string): Promise<void>;
  uploadSalonImage(salonId: string, image: Blob, kind: "logo" | "portfolio"): Promise<string>;

  // --- super admin ---
  updatePlatformSettings(settings: PlatformSettings): Promise<PlatformSettings>;
  getPlatformOverview(): Promise<SalonWithStats[]>;
  listOrders(): Promise<PurchaseOrder[]>;
  createSalon(input: CreateSalonInput): Promise<{ salonId: string; slug: string }>;
  reviewOrder(orderId: string, action: "approve" | "reject", ownerPassword?: string): Promise<PurchaseOrder>;
  updateSalonPlan(salonId: string, patch: SalonPlanPatch): Promise<void>;
  deleteSalon(salonId: string): Promise<void>;
  setUserPassword(userId: string, password: string): Promise<void>;
  setUserActive(userId: string, active: boolean): Promise<void>;
  listErrorReports(): Promise<ClientErrorReport[]>;
  clearErrorReports(): Promise<void>;

  // --- both admins ---
  exportBackup(): Promise<unknown>;

  // --- infrastructure ---
  /** null = the version function is missing on the server (migrations not run). */
  getSchemaVersion(): Promise<number | null>;
  /** Live updates. The callback fires (debounced by the caller) when data changes. */
  subscribe(topic: ChangeTopic, salonId: string | null, onChange: () => void): () => void;
  reportError(context: string, message: string, details?: Record<string, unknown>): Promise<void>;
}

export type { CustomerRecord };
