import { beforeEach, describe, expect, it } from "vitest";
import { LocalBackend, type KeyValueStore } from "../backend/local";
import { calculateOrderPriceUsd, PLAN_PRESETS } from "../extensions";

function memStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

// Sunday 13 Dec 2026, 09:00 — the seed puts "tomorrow" bookings on Monday 14 Dec
const NOW = new Date(2026, 11, 13, 9, 0);
let api: LocalBackend;

beforeEach(() => {
  api = new LocalBackend({ store: memStore(), now: () => NOW });
});

describe("sign-in and roles", () => {
  it("rejects a wrong password and accepts the right one", async () => {
    await expect(api.signIn("09121111111", "nope")).rejects.toThrow("نادرست");
    const s = await api.signIn("۰۹۱۲۱۱۱۱۱۱۱", "111111");
    expect(s.role).toBe("salon_admin");
    expect(s.salonSlug).toBe("rosegold");
  });

  it("a salon owner cannot open another salon or super-admin data", async () => {
    await api.signIn("09121111111", "111111");
    await expect(api.getSalonDashboard("niloofar")).rejects.toThrow("دسترسی ندارید");
    await expect(api.getPlatformOverview()).rejects.toThrow("فقط مدیر کل");
    await expect(api.updateSalonPlan("sal-1", { quota: { maxMonthlyBookings: 0 } })).rejects.toThrow("فقط مدیر کل");
  });

  it("a deactivated owner can no longer sign in", async () => {
    await api.signIn("09120000000", "123456");
    await api.setUserActive("usr-nil", false);
    await api.signOut();
    await expect(api.signIn("09122222222", "222222")).rejects.toThrow("غیرفعال");
  });
});

describe("public booking", () => {
  it("hides other customers' details from the public page", async () => {
    const data = await api.getPublicSalon("rosegold");
    expect(data).not.toBeNull();
    expect(data!.salon.ownerPhone).toBe("");
    expect(data!.busy.length).toBeGreaterThan(0);
    expect(data!.busy.every((b) => b.customerPhone === "" && b.customerName === "")).toBe(true);
  });

  it("books, blocks a double booking, and tracks only with code + phone", async () => {
    const apt = await api.bookAppointment("rosegold", {
      customerName: "تست",
      customerPhone: "09350000000",
      serviceId: "srv-4",
      staffId: "stf-1",
      date: "2026-12-14",
      time: "09:00",
      source: "online",
    });
    expect(apt.status).toBe("pending");
    await expect(
      api.bookAppointment("rosegold", {
        customerName: "دوم",
        customerPhone: "09350000001",
        serviceId: "srv-4",
        staffId: "stf-1",
        date: "2026-12-14",
        time: "09:15",
        source: "online",
      })
    ).rejects.toThrow("رزرو شده");
    expect(await api.trackAppointments("rosegold", apt.trackingCode, "09129999999")).toHaveLength(0);
    expect(await api.trackAppointments("rosegold", apt.trackingCode, "09350000000")).toHaveLength(1);
    const cancelled = await api.cancelAppointmentPublic("rosegold", apt.trackingCode, "09350000000", apt.id);
    expect(cancelled.status).toBe("cancelled");
  });

  it("refuses online booking when the extension is off, and notebook booking for guests", async () => {
    await expect(
      api.bookAppointment("niloofar", {
        customerName: "x", customerPhone: "09350000000", serviceId: "srv-6", staffId: "any",
        date: "2026-12-14", time: "10:00", source: "online",
      })
    ).rejects.toThrow("رزرو آنلاین");
    await expect(
      api.bookAppointment("rosegold", {
        customerName: "x", customerPhone: "09350000000", serviceId: "srv-4", staffId: "any",
        date: "2026-12-14", time: "15:00", source: "notebook",
      })
    ).rejects.toThrow("دسترسی ندارید");
  });

  it("refuses times in the past", async () => {
    await expect(
      api.bookAppointment("rosegold", {
        customerName: "x", customerPhone: "09350000000", serviceId: "srv-4", staffId: "any",
        date: "2026-12-13", time: "09:00", source: "online",
      })
    ).rejects.toThrow("گذشته");
  });
});

describe("salon admin limits", () => {
  it("enforces the staff quota of the plan", async () => {
    await api.signIn("09122222222", "222222"); // starter: max 2 staff, has 1
    await api.createStaff("sal-2", { name: "دوم", specialty: "", schedule: { workDays: [6], startTime: "09:00", endTime: "17:00" } });
    await expect(
      api.createStaff("sal-2", { name: "سوم", specialty: "", schedule: { workDays: [6], startTime: "09:00", endTime: "17:00" } })
    ).rejects.toThrow("سقف تعداد متخصصین");
  });
});

describe("orders", () => {
  it("prices presets at their base price, ignoring what the browser sends", async () => {
    const order = await api.createOrder({
      salonName: "مهتاب ۲",
      salonSlug: "Mahtab2",
      ownerPhone: "09127777777",
      accentColor: "#000000",
      planId: "growth",
      extensions: PLAN_PRESETS[1].extensions,
      quota: PLAN_PRESETS[1].quota,
      paymentRef: "123456",
      payerCardLast4: "",
    });
    expect(order.amountUsdSnapshot).toBe(15);
    expect(order.salonSlug).toBe("mahtab2");
  });

  it("approving an order creates the salon and its owner login", async () => {
    await api.signIn("09120000000", "123456");
    await expect(api.reviewOrder("ord-seed-1", "approve", "123")).rejects.toThrow("۶ کاراکتر");
    const o = await api.reviewOrder("ord-seed-1", "approve", "mahtab-pass");
    expect(o.status).toBe("approved");
    await api.signOut();
    const s = await api.signIn("09125555555", "mahtab-pass");
    expect(s.salonSlug).toBe("mahtab");
  });
});

describe("pricing parity with the SQL function", () => {
  // the same numbers are asserted in supabase/tests/security_and_booking_test.sql
  it("matches calc_order_price_usd", () => {
    const none = { online_booking: false, quota_boost: false, customer_directory: false, smart_retention: false, reminders: false, portfolio: false };
    expect(calculateOrderPriceUsd("growth", none, { maxMonthlyBookings: 1, maxStaff: 1 })).toBe(15);
    expect(
      calculateOrderPriceUsd("custom", { ...none, online_booking: true, portfolio: true }, { maxMonthlyBookings: 300, maxStaff: 4, maxMonthlySms: 300 })
    ).toBe(8 + 5 + 2 + 5 + 3);
  });
});
