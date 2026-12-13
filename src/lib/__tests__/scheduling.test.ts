import { describe, expect, it } from "vitest";
import {
  buildDaySlotsForService,
  computeRetentionDueList,
  getMonthlyBookingCount,
  intervalsOverlap,
  isStaffAvailableForSlot,
  minutesToTime,
  timeToMinutes,
} from "../scheduling";
import type { Appointment, Salon, Service, Staff } from "../types";

const salon = { id: "sal-1", slotIntervalMinutes: 30 } as Salon;

const staff: Staff = {
  id: "stf-1",
  salonId: "sal-1",
  name: "سارا",
  specialty: "مو",
  schedule: { workDays: [6, 0, 1, 2, 3, 4], startTime: "09:00", endTime: "12:00" },
  active: true,
};

const service: Service = {
  id: "srv-1",
  salonId: "sal-1",
  name: "کوتاهی",
  category: "مو",
  durationMinutes: 60,
  price: 500000,
  description: "",
  staffIds: ["stf-1"],
  repeatCycleDays: 30,
  active: true,
};

function apt(partial: Partial<Appointment>): Appointment {
  return {
    id: "apt-1",
    salonId: "sal-1",
    trackingCode: "RZ-1000",
    customerName: "مشتری",
    customerPhone: "09120000001",
    serviceId: "srv-1",
    staffId: "stf-1",
    date: "2026-12-14",
    time: "10:00",
    durationMinutes: 60,
    priceSnapshot: 500000,
    source: "online",
    status: "confirmed",
    createdAt: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

describe("time helpers", () => {
  it("round-trips HH:mm", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(minutesToTime(570)).toBe("09:30");
  });

  it("detects overlapping intervals but not touching ones", () => {
    expect(intervalsOverlap(600, 60, 630, 30)).toBe(true);
    expect(intervalsOverlap(600, 60, 660, 30)).toBe(false);
  });
});

describe("staff availability", () => {
  // 2026-12-14 is a Monday (work day); 2026-12-18 is a Friday (day off)
  it("rejects a day off and slots outside the shift", () => {
    const base = { staff, durationMinutes: 60, appointments: [], services: [service] };
    expect(isStaffAvailableForSlot({ ...base, date: "2026-12-18", startMinutes: 600 })).toBe(false);
    expect(isStaffAvailableForSlot({ ...base, date: "2026-12-14", startMinutes: 660 + 30 })).toBe(false);
    expect(isStaffAvailableForSlot({ ...base, date: "2026-12-14", startMinutes: 540 })).toBe(true);
  });

  it("rejects a clash but ignores cancelled appointments", () => {
    const base = { staff, date: "2026-12-14", startMinutes: 630, durationMinutes: 60, services: [service] };
    expect(isStaffAvailableForSlot({ ...base, appointments: [apt({})] })).toBe(false);
    expect(isStaffAvailableForSlot({ ...base, appointments: [apt({ status: "cancelled" })] })).toBe(true);
  });
});

describe("day slots", () => {
  it("marks booked slots and keeps free ones", () => {
    const slots = buildDaySlotsForService({
      salon,
      service,
      date: "2026-12-14",
      staffId: "any",
      staffList: [staff],
      appointments: [apt({})],
      services: [service],
      now: new Date(2026, 11, 13, 9),
    });
    const byTime = Object.fromEntries(slots.map((s) => [s.time, s]));
    expect(byTime["09:00"].available).toBe(true);
    expect(byTime["10:00"].reason).toBe("booked");
    expect(byTime["11:00"].available).toBe(true);
    // last slot must end by 12:00
    expect(byTime["11:30"]).toBeUndefined();
  });

  it("marks past slots today as unavailable", () => {
    const slots = buildDaySlotsForService({
      salon,
      service,
      date: "2026-12-14",
      staffId: "stf-1",
      staffList: [staff],
      appointments: [],
      services: [service],
      now: new Date(2026, 11, 14, 10, 0),
    });
    expect(slots.find((s) => s.time === "09:30")?.reason).toBe("past");
    expect(slots.find((s) => s.time === "11:00")?.available).toBe(true);
  });
});

describe("quota and retention", () => {
  it("counts this Jalali month's non-cancelled bookings", () => {
    // آذر ۱۴۰۵ = ۲۲ نوامبر تا ۲۱ دسامبر ۲۰۲۶
    const list = [
      apt({ id: "a", date: "2026-12-01" }),
      apt({ id: "b", date: "2026-12-20", status: "cancelled" }),
      apt({ id: "c", date: "2026-11-30" }),
      apt({ id: "d", date: "2026-11-21" }), // آبان
      apt({ id: "e", date: "2026-12-22" }), // دی
    ];
    expect(getMonthlyBookingCount("sal-1", list, "1405-09")).toBe(2);
  });

  it("lists customers whose repeat cycle is due soon", () => {
    const due = computeRetentionDueList({
      salonId: "sal-1",
      appointments: [apt({ date: "2026-11-15", status: "completed" })],
      services: [service],
      now: new Date(2026, 11, 13),
    });
    expect(due).toHaveLength(1);
    expect(due[0].dueDate).toBe("2026-12-15");
    expect(due[0].daysUntilDue).toBe(2);
  });
});
