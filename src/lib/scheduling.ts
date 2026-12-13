import { getDayOfWeekFromIso } from "./format";
import { jalaliMonthKey, todayIsoLocal } from "./jalali";
import { Appointment, Salon, Service, Staff } from "./types";

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (totalMinutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function intervalsOverlap(
  startA: number,
  durationA: number,
  startB: number,
  durationB: number
): boolean {
  return startA < startB + durationB && startB < startA + durationA;
}

export function getEligibleStaffForService(service: Service, staffList: Staff[]): Staff[] {
  const allowedIds = new Set(service.staffIds || []);
  return staffList.filter((st) => st.active && allowedIds.has(st.id));
}

export function isStaffWorkingAt(
  staff: Staff,
  dateIso: string,
  startMinutes: number,
  durationMinutes: number
): boolean {
  if (!staff.active) return false;
  const dow = getDayOfWeekFromIso(dateIso);
  if (!staff.schedule.workDays.includes(dow)) return false;

  const shiftStart = timeToMinutes(staff.schedule.startTime);
  const shiftEnd = timeToMinutes(staff.schedule.endTime);
  return startMinutes >= shiftStart && startMinutes + durationMinutes <= shiftEnd;
}

export function isStaffAvailableForSlot(params: {
  staff: Staff;
  date: string;
  startMinutes: number;
  durationMinutes: number;
  appointments: Appointment[];
  services: Service[];
  excludeAppointmentId?: string;
}): boolean {
  const {
    staff,
    date,
    startMinutes,
    durationMinutes,
    appointments,
    services,
    excludeAppointmentId,
  } = params;

  if (!isStaffWorkingAt(staff, date, startMinutes, durationMinutes)) {
    return false;
  }

  return !appointments.some((apt) => {
    if (apt.id === excludeAppointmentId) return false;
    if (apt.status === "cancelled") return false;
    if (apt.staffId !== staff.id || apt.date !== date) return false;

    const aptStart = timeToMinutes(apt.time);
    const srv = services.find((s) => s.id === apt.serviceId);
    const aptDur = apt.durationMinutes || srv?.durationMinutes || 60;
    return intervalsOverlap(startMinutes, durationMinutes, aptStart, aptDur);
  });
}

export interface SlotStatus {
  time: string;
  period: "morning" | "afternoon" | "evening";
  available: boolean;
  reason?: "booked" | "past" | "off";
  availableStaffId?: string;
}

export function getTimePeriod(minutes: number): "morning" | "afternoon" | "evening" {
  if (minutes < 12 * 60) return "morning";
  if (minutes < 17 * 60) return "afternoon";
  return "evening";
}

export function buildDaySlotsForService(params: {
  salon: Salon;
  service: Service;
  date: string;
  staffId: string; // specific staffId or "any"
  staffList: Staff[];
  appointments: Appointment[];
  services: Service[];
  now?: Date;
}): SlotStatus[] {
  const {
    salon,
    service,
    date,
    staffId,
    staffList,
    appointments,
    services,
    now = new Date(),
  } = params;

  const eligible = getEligibleStaffForService(service, staffList);
  const candidates =
    staffId === "any" ? eligible : eligible.filter((st) => st.id === staffId);

  if (candidates.length === 0) return [];

  const minStart = Math.min(...candidates.map((c) => timeToMinutes(c.schedule.startTime)));
  const maxEnd = Math.max(...candidates.map((c) => timeToMinutes(c.schedule.endTime)));
  const interval = Math.max(15, salon.slotIntervalMinutes || 30);

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const isToday = date === todayIso;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const slots: SlotStatus[] = [];

  for (let t = minStart; t + service.durationMinutes <= maxEnd; t += interval) {
    const time = minutesToTime(t);
    const period = getTimePeriod(t);

    if (isToday && t <= nowMinutes + 15) {
      slots.push({ time, period, available: false, reason: "past" });
      continue;
    }

    const anyoneWorking = candidates.some((st) =>
      isStaffWorkingAt(st, date, t, service.durationMinutes)
    );
    if (!anyoneWorking) {
      slots.push({ time, period, available: false, reason: "off" });
      continue;
    }

    const freeStaff = candidates.find((st) =>
      isStaffAvailableForSlot({
        staff: st,
        date,
        startMinutes: t,
        durationMinutes: service.durationMinutes,
        appointments,
        services,
      })
    );

    if (!freeStaff) {
      slots.push({ time, period, available: false, reason: "booked" });
    } else {
      slots.push({
        time,
        period,
        available: true,
        availableStaffId: freeStaff.id,
      });
    }
  }

  return slots;
}

/** کلید ماه شمسیِ امروز، مثلاً "1405-09". سهمیه‌ی ماهانه بر اساس ماه شمسی شمرده می‌شود. */
export function getCurrentMonthPrefix(now: Date = new Date()): string {
  return jalaliMonthKey(todayIsoLocal(now));
}

export function getMonthlyBookingCount(
  salonId: string,
  appointments: Appointment[],
  /** ماه شمسی به شکل "1405-09" (از jalaliMonthKey) */
  jalaliMonth: string = getCurrentMonthPrefix()
): number {
  return appointments.filter(
    (a) =>
      a.salonId === salonId &&
      a.status !== "cancelled" &&
      jalaliMonthKey(a.date) === jalaliMonth
  ).length;
}

export interface RetentionDueItem {
  customerPhone: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  lastVisitDate: string;
  cycleDays: number;
  dueDate: string;
  daysUntilDue: number;
}

export function computeRetentionDueList(params: {
  salonId: string;
  appointments: Appointment[];
  services: Service[];
  now?: Date;
}): RetentionDueItem[] {
  const { salonId, appointments, services, now = new Date() } = params;
  const serviceMap = new Map(services.map((s) => [s.id, s]));

  // Track latest visit per (customerPhone + serviceId)
  const latestMap = new Map<string, Appointment>();
  for (const apt of appointments) {
    if (apt.salonId !== salonId) continue;
    if (apt.status !== "completed" && apt.status !== "confirmed") continue;
    const srv = serviceMap.get(apt.serviceId);
    if (!srv || !srv.repeatCycleDays || srv.repeatCycleDays <= 0) continue;

    const key = `${apt.customerPhone}::${apt.serviceId}`;
    const prev = latestMap.get(key);
    if (!prev || apt.date > prev.date) {
      latestMap.set(key, apt);
    }
  }

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dueList: RetentionDueItem[] = [];

  for (const apt of latestMap.values()) {
    const srv = serviceMap.get(apt.serviceId)!;
    const cycleDays = srv.repeatCycleDays!;
    const [y, m, d] = apt.date.split("-").map(Number);
    const dueObj = new Date(y, m - 1, d + cycleDays);
    const dueDate = `${dueObj.getFullYear()}-${String(dueObj.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(dueObj.getDate()).padStart(2, "0")}`;

    const daysUntilDue = Math.round((dueObj.getTime() - todayMidnight) / (1000 * 60 * 60 * 24));
    // Show customers due within the next 10 days or overdue up to 30 days
    if (daysUntilDue <= 10 && daysUntilDue >= -30) {
      dueList.push({
        customerPhone: apt.customerPhone,
        customerName: apt.customerName,
        serviceId: srv.id,
        serviceName: srv.name,
        lastVisitDate: apt.date,
        cycleDays,
        dueDate,
        daysUntilDue,
      });
    }
  }

  return dueList.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}
