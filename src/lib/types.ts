export type ExtensionKey =
  | "online_booking"
  | "quota_boost"
  | "customer_directory"
  | "smart_retention"
  | "reminders"
  | "portfolio";

export type PlanId = "starter" | "growth" | "pro" | "custom";

export type SalonExtensions = Record<ExtensionKey, boolean>;

export interface SalonQuota {
  maxMonthlyBookings: number; // 0 means unlimited
  maxStaff: number; // 0 means unlimited
  maxMonthlySms?: number; // 0 means no SMS
}

export interface SalonBranding {
  logoUrl?: string;
  accentColor: string;
}

export interface Salon {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  instagram?: string;
  ownerPhone: string;
  planId: PlanId;
  active: boolean;
  branding: SalonBranding;
  extensions: SalonExtensions;
  quota: SalonQuota;
  slotIntervalMinutes: number;
  createdAt: string;
}

export interface Service {
  id: string;
  salonId: string;
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
  description: string;
  staffIds: string[];
  repeatCycleDays?: number;
  active: boolean;
}

export interface StaffSchedule {
  workDays: number[]; // JS Date.getDay(): 0=Sun, 1=Mon, ..., 6=Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface Staff {
  id: string;
  salonId: string;
  name: string;
  specialty: string;
  bio?: string;
  schedule: StaffSchedule;
  active: boolean;
}

export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled";
export type BookingSource = "notebook" | "online";

export interface Appointment {
  id: string;
  salonId: string;
  trackingCode: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  staffId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes: number;
  priceSnapshot: number;
  source: BookingSource;
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
}

export interface CustomerRecord {
  id: string;
  salonId: string;
  name: string;
  phone: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioItem {
  id: string;
  salonId: string;
  title: string;
  category: string;
  imageUrl: string;
  createdAt: string;
}

export type OrderStatus = "pending" | "approved" | "rejected";

export interface PurchaseOrder {
  id: string;
  orderCode: string;
  salonName: string;
  salonSlug: string;
  ownerPhone: string;
  accentColor: string;
  planId: PlanId;
  extensions: SalonExtensions;
  quota: SalonQuota;
  amountToman: number;
  amountUsdSnapshot: number;
  paymentRef: string;
  payerCardLast4?: string;
  status: OrderStatus;
  salonId?: string | null;
  createdAt: string;
  reviewedAt?: string;
}

export interface PlatformSettings {
  usdToTomanRate: number;
  paymentCard: {
    cardNumber: string;
    holderName: string;
    bankName: string;
  };
}

export type UserRole = "super_admin" | "salon_admin";

/** The signed-in user (one Supabase login per person). */
export interface Session {
  userId: string;
  role: UserRole;
  salonId: string | null;
  salonSlug: string | null;
  name: string;
  phone: string;
}

export interface SalonOwnerInfo {
  userId: string;
  name: string;
  phone: string;
  active: boolean;
}

export interface SalonWithStats extends Salon {
  owner: SalonOwnerInfo | null;
  stats: {
    usedThisMonth: number;
    staffCount: number;
    serviceCount: number;
  };
}

/** What the public booking page is allowed to see (no other customers' details). */
export interface PublicSalonData {
  salon: Salon;
  services: Service[];
  staff: Staff[];
  portfolio: PortfolioItem[];
  /** Taken time slots only; names and phone numbers are blank. */
  busy: Appointment[];
}

export interface SalonDashboardData {
  salon: Salon;
  services: Service[];
  staff: Staff[];
  appointments: Appointment[];
  customers: CustomerRecord[];
  portfolio: PortfolioItem[];
}

export interface ClientErrorReport {
  id: string;
  createdAt: string;
  context: string;
  message: string;
  page?: string | null;
  salonSlug?: string | null;
  userAgent?: string | null;
  appVersion?: string | null;
}
