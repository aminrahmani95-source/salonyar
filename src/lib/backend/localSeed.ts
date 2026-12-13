import type {
  Appointment,
  ClientErrorReport,
  CustomerRecord,
  PlatformSettings,
  PortfolioItem,
  PurchaseOrder,
  Salon,
  Service,
  Staff,
  UserRole,
} from "../types";

/** A sign-in account in local (no-server) mode. Passwords are sample values only. */
export interface LocalUser {
  id: string;
  phone: string;
  password: string;
  role: UserRole;
  salonId: string | null;
  name: string;
  active: boolean;
}

export interface LocalDb {
  version: 1;
  settings: PlatformSettings;
  users: LocalUser[];
  salons: Salon[];
  services: Service[];
  staff: Staff[];
  appointments: Appointment[];
  customers: CustomerRecord[];
  portfolio: PortfolioItem[];
  orders: PurchaseOrder[];
  errors: ClientErrorReport[];
}

/** Sample sign-ins shown on the login screen in local mode. */
export const LOCAL_DEMO_ACCOUNTS = [
  { role: "مدیر کل پلتفرم", phone: "09120000000", password: "123456" },
  { role: "مدیر سالن رُز (پلن حرفه‌ای)", phone: "09121111111", password: "111111" },
  { role: "مدیر سالن نیلوفر (پلن شروع)", phone: "09122222222", password: "222222" },
];

function isoDaysFromToday(days: number, now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Next date (from tomorrow on) that is not a Friday, so seeded bookings fall on work days. */
function nextWorkday(offset: number, now: Date): string {
  let n = offset;
  for (;;) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
    if (d.getDay() !== 5) return isoDaysFromToday(n, now);
    n += 1;
  }
}

export function buildLocalSeed(now: Date = new Date()): LocalDb {
  const created = now.toISOString();
  const allWeek = [6, 0, 1, 2, 3, 4]; // شنبه تا پنج‌شنبه
  const partWeek = [6, 0, 1, 2, 3]; // شنبه تا چهارشنبه
  const today = isoDaysFromToday(0, now);
  const tomorrow = nextWorkday(1, now);

  const salons: Salon[] = [
    {
      id: "sal-1",
      slug: "rosegold",
      name: "استودیو زیبایی رُز",
      tagline: "خدمات تخصصی ناخن، رنگ مو و اسکین‌کر",
      address: "تهران، سعادت‌آباد، بلوار دریا، پلاک ۲۴",
      phone: "021-88664422",
      instagram: "rose.studio",
      ownerPhone: "09121111111",
      planId: "pro",
      active: true,
      branding: { logoUrl: "", accentColor: "#18181B" },
      extensions: {
        online_booking: true,
        quota_boost: true,
        customer_directory: true,
        smart_retention: true,
        reminders: true,
        portfolio: true,
      },
      quota: { maxMonthlyBookings: 600, maxStaff: 15, maxMonthlySms: 600 },
      slotIntervalMinutes: 30,
      createdAt: created,
    },
    {
      id: "sal-2",
      slug: "niloofar",
      name: "سالن نیلوفر",
      tagline: "دفتر نوبت دیجیتال — پذیرش تلفنی و حضوری",
      address: "تهران، جردن، خیابان گلشهر، پلاک ۸",
      phone: "021-22003344",
      instagram: "",
      ownerPhone: "09122222222",
      planId: "starter",
      active: true,
      branding: { logoUrl: "", accentColor: "#9F1239" },
      extensions: {
        online_booking: false,
        quota_boost: false,
        customer_directory: false,
        smart_retention: false,
        reminders: false,
        portfolio: false,
      },
      quota: { maxMonthlyBookings: 100, maxStaff: 2, maxMonthlySms: 0 },
      slotIntervalMinutes: 30,
      createdAt: created,
    },
  ];

  const staff: Staff[] = [
    {
      id: "stf-1",
      salonId: "sal-1",
      name: "سارا محمدی",
      specialty: "متخصص رنگ و کوتاهی مو",
      bio: "۸ سال سابقه تخصصی بالیاژ و استایل مو",
      schedule: { workDays: allWeek, startTime: "09:00", endTime: "18:00" },
      active: true,
    },
    {
      id: "stf-2",
      salonId: "sal-1",
      name: "نیلوفر کریمی",
      specialty: "ناخن‌کار حرفه‌ای",
      bio: "متخصص کاشت ژل، لمینت و طراحی مینیمال",
      schedule: { workDays: allWeek, startTime: "10:00", endTime: "20:00" },
      active: true,
    },
    {
      id: "stf-3",
      salonId: "sal-1",
      name: "مریم حسینی",
      specialty: "اسکین‌کر و فیشیال",
      bio: "مراقبت تخصصی پوست و آبرسانی عمیق",
      schedule: { workDays: partWeek, startTime: "10:00", endTime: "17:00" },
      active: true,
    },
    {
      id: "stf-4",
      salonId: "sal-2",
      name: "هانیه تهرانی",
      specialty: "کوپ و استایل مو",
      bio: "کوتاهی ژورنالی و براشینگ",
      schedule: { workDays: allWeek, startTime: "09:30", endTime: "19:00" },
      active: true,
    },
  ];

  const services: Service[] = [
    { id: "srv-1", salonId: "sal-1", name: "کاشت و طراحی مینیمال ناخن", category: "ناخن", durationMinutes: 90, price: 680000, description: "کاشت ژل یا پودر با لاک‌ژل برند و طراحی ظریف", staffIds: ["stf-2"], repeatCycleDays: 28, active: true },
    { id: "srv-2", salonId: "sal-1", name: "ترمیم و لمینت ناخن", category: "ناخن", durationMinutes: 60, price: 450000, description: "ترمیم کامل، استحکام‌سازی لمینت و لاک‌ژل", staffIds: ["stf-2"], repeatCycleDays: 25, active: true },
    { id: "srv-3", salonId: "sal-1", name: "رنگ، بالیاژ و آمبره مو", category: "مو", durationMinutes: 150, price: 2800000, description: "رنگ بدون آمونیاک همراه با احیا و اولاپلکس‌تراپی", staffIds: ["stf-1"], repeatCycleDays: 45, active: true },
    { id: "srv-4", salonId: "sal-1", name: "کوتاهی و استایل ژورنالی مو", category: "مو", durationMinutes: 45, price: 480000, description: "کوتاهی متناسب با فرم صورت و براشینگ", staffIds: ["stf-1"], repeatCycleDays: 60, active: true },
    { id: "srv-5", salonId: "sal-1", name: "فیشیال و پاکسازی عمیق پوست", category: "پوست", durationMinutes: 75, price: 950000, description: "آبرسانی عمیق و لایه‌برداری ملایم متناسب با نوع پوست", staffIds: ["stf-3"], repeatCycleDays: 30, active: true },
    { id: "srv-6", salonId: "sal-2", name: "کوتاهی و براشینگ مو", category: "مو", durationMinutes: 60, price: 420000, description: "نوبت‌دهی تلفنی و حضوری", staffIds: ["stf-4"], repeatCycleDays: 45, active: true },
  ];

  const apt = (a: Partial<Appointment> & Pick<Appointment, "id" | "trackingCode" | "customerName" | "customerPhone" | "serviceId" | "staffId" | "date" | "time">): Appointment => {
    const srv = services.find((s) => s.id === a.serviceId)!;
    return {
      salonId: srv.salonId,
      durationMinutes: srv.durationMinutes,
      priceSnapshot: srv.price,
      source: "online",
      status: "confirmed",
      notes: "",
      createdAt: created,
      ...a,
    };
  };

  const appointments: Appointment[] = [
    apt({ id: "apt-seed-1", trackingCode: "SN-412001", customerName: "مهسا علوی", customerPhone: "09123456789", serviceId: "srv-1", staffId: "stf-2", date: isoDaysFromToday(-26, now), time: "11:00", status: "completed", notes: "فرنچ سفید خیلی ظریف" }),
    apt({ id: "apt-seed-2", trackingCode: "SN-529002", customerName: "نگار شریفی", customerPhone: "09129876543", serviceId: "srv-3", staffId: "stf-1", date: isoDaysFromToday(-42, now), time: "10:00", source: "notebook", status: "completed", notes: "رنگ پایه شماره ۷ دودی" }),
    apt({ id: "apt-seed-3", trackingCode: "SN-630103", customerName: "پریسا فرهادی", customerPhone: "09351112233", serviceId: "srv-5", staffId: "stf-3", date: today, time: "14:00" }),
    apt({ id: "apt-seed-4", trackingCode: "SN-630104", customerName: "الهام رضایی", customerPhone: "09191234567", serviceId: "srv-2", staffId: "stf-2", date: tomorrow, time: "12:00", status: "pending" }),
    apt({ id: "apt-seed-5", trackingCode: "SN-630105", customerName: "سمیرا نادری", customerPhone: "09027654321", serviceId: "srv-6", staffId: "stf-4", date: tomorrow, time: "11:00", source: "notebook" }),
  ];

  const customers: CustomerRecord[] = [
    { id: "cus-1", salonId: "sal-1", name: "مهسا علوی", phone: "09123456789", notes: "علاقه‌مند به طراحی فرنچ مینیمال — حساسیت ندارد", createdAt: created, updatedAt: created },
    { id: "cus-2", salonId: "sal-1", name: "نگار شریفی", phone: "09129876543", notes: "فرمول رنگ: پایه ۷.۱ + اکسیدان ۶٪", createdAt: created, updatedAt: created },
    { id: "cus-3", salonId: "sal-1", name: "پریسا فرهادی", phone: "09351112233", notes: "", createdAt: created, updatedAt: created },
    { id: "cus-4", salonId: "sal-1", name: "الهام رضایی", phone: "09191234567", notes: "", createdAt: created, updatedAt: created },
  ];

  // Sample photos are simple generated pictures (no external image hosts, which may be blocked in Iran).
  const swatch = (a: string, b: string, label: string) =>
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="700" height="700" fill="url(#g)"/><text x="350" y="370" font-size="44" text-anchor="middle" fill="white" font-family="Tahoma">${label}</text></svg>`
    );

  const portfolio: PortfolioItem[] = [
    { id: "prt-1", salonId: "sal-1", title: "فرنچ مینیمال و لمینت طبیعی", category: "ناخن", imageUrl: swatch("#F8ECF0", "#8B324F", "نمونه ناخن"), createdAt: created },
    { id: "prt-2", salonId: "sal-1", title: "بالیاژ گرم و استایل ویو", category: "مو", imageUrl: swatch("#F3E6D8", "#92400E", "نمونه مو"), createdAt: created },
    { id: "prt-3", salonId: "sal-1", title: "فیشیال و آبرسانی عمیق پوست", category: "پوست", imageUrl: swatch("#E7F5EF", "#065F46", "نمونه پوست"), createdAt: created },
  ];

  const orders: PurchaseOrder[] = [
    {
      id: "ord-seed-1",
      orderCode: "ORD-100201",
      salonName: "سالن مهتاب",
      salonSlug: "mahtab",
      ownerPhone: "09125555555",
      accentColor: "#6B21A8",
      planId: "growth",
      extensions: { online_booking: true, quota_boost: true, customer_directory: false, smart_retention: false, reminders: true, portfolio: true },
      quota: { maxMonthlyBookings: 300, maxStaff: 6, maxMonthlySms: 300 },
      amountToman: 15 * 300000,
      amountUsdSnapshot: 15,
      paymentRef: "784512",
      payerCardLast4: "4321",
      status: "pending",
      createdAt: created,
    },
  ];

  return {
    version: 1,
    settings: {
      usdToTomanRate: 300000,
      paymentCard: { cardNumber: "6037-0000-0000-0000", holderName: "نمونه — کارت آزمایشی", bankName: "بانک نمونه" },
    },
    users: [
      { id: "usr-super", phone: "09120000000", password: "123456", role: "super_admin", salonId: null, name: "مدیر کل (نمونه)", active: true },
      { id: "usr-rose", phone: "09121111111", password: "111111", role: "salon_admin", salonId: "sal-1", name: "مدیر رُز", active: true },
      { id: "usr-nil", phone: "09122222222", password: "222222", role: "salon_admin", salonId: "sal-2", name: "مدیر نیلوفر", active: true },
    ],
    salons,
    services,
    staff,
    appointments,
    customers,
    portfolio,
    orders,
    errors: [],
  };
}
