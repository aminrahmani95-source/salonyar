"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Globe } from "lucide-react";
import type { Appointment, Service, Staff } from "@/lib/types";
import { PERSIAN_WEEKDAYS, toPersianDigits } from "@/lib/format";
import { isoToJalali, jalaliMonthTitle, weekdayOfIso } from "@/lib/jalali";
import { minutesToTime, timeToMinutes } from "@/lib/scheduling";
import { BEAUTY_META, beautyKind } from "@/lib/beauty";
import { Icon3D } from "@/components/shared/Icon3D";

const HOUR_PX = 64;
const GUTTER = 44;

function currentMinutes(): number {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}
const PX_PER_MIN = HOUR_PX / 60;

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y, m - 1, d + n, 12);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** رنگ هر وضعیت روی تقویم */
export const CAL_STATUS: Record<string, { box: string; label: string }> = {
  pending: { box: "bg-amber-50 border-amber-500 text-amber-900", label: "در انتظار تایید" },
  confirmed: { box: "bg-blush border-brand text-ink", label: "تایید شده" },
  completed: { box: "bg-emerald-50 border-emerald-600 text-emerald-800", label: "انجام شد" },
  cancelled: { box: "bg-mist border-line text-faint line-through", label: "لغو شده" },
};

// ---------------------------------------------------------------------------
// نوار روزهای هفته
// ---------------------------------------------------------------------------
export function WeekStrip({
  date,
  todayIso,
  onChange,
  countsByDate,
}: {
  date: string;
  todayIso: string;
  onChange: (iso: string) => void;
  countsByDate: Record<string, number>;
}) {
  // هفته از شنبه شروع می‌شود
  const back = (weekdayOfIso(date) + 1) % 7;
  const start = addDays(date, -back);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const [jy, jm] = isoToJalali(date);

  return (
    <div className="space-y-3 lg:max-w-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold text-ink">{toPersianDigits(jalaliMonthTitle(jy, jm))}</div>
        <div className="flex items-center gap-1">
          {date !== todayIso && (
            <button
              type="button"
              onClick={() => onChange(todayIso)}
              className="h-8 px-3 rounded-lg border border-line text-xs font-bold text-ink-2 hover:bg-mist cursor-pointer"
            >
              امروز
            </button>
          )}
          <button
            type="button"
            aria-label="هفته‌ی قبل"
            onClick={() => onChange(addDays(date, -7))}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-2 hover:bg-mist cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="هفته‌ی بعد"
            onClick={() => onChange(addDays(date, 7))}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-2 hover:bg-mist cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((iso) => {
          const sel = iso === date;
          const isToday = iso === todayIso;
          const wd = PERSIAN_WEEKDAYS.find((w) => w.day === weekdayOfIso(iso));
          const count = countsByDate[iso] ?? 0;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onChange(iso)}
              aria-pressed={sel}
              aria-label={`${wd?.label} ${toPersianDigits(isoToJalali(iso)[2])}${count ? `، ${toPersianDigits(count)} نوبت` : ""}`}
              className={`h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                sel ? "bg-brand-fill text-white" : "hover:bg-mist text-ink"
              }`}
            >
              <span className={`text-[11px] ${sel ? "text-white/80" : "text-faint"}`}>{wd?.short}</span>
              <span className={`text-base leading-none ${sel || isToday ? "font-bold" : ""}`}>
                {toPersianDigits(isoToJalali(iso)[2])}
              </span>
              <span
                className={`w-1 h-1 rounded-full ${
                  count ? (sel ? "bg-white" : "bg-brand") : "bg-transparent"
                }`}
                aria-hidden
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// تقویم روزانه با ستون هر متخصص
// ---------------------------------------------------------------------------
interface DayCalendarProps {
  date: string;
  todayIso: string;
  staff: Staff[];
  appointments: Appointment[];
  services: Service[];
  slotMinutes: number;
  onOpen: (apt: Appointment) => void;
  onEmptySlot: (staffId: string, time: string) => void;
}

export function DayCalendar({
  date,
  todayIso,
  staff,
  appointments,
  services,
  slotMinutes,
  onOpen,
  onEmptySlot,
}: DayCalendarProps) {
  const dow = weekdayOfIso(date);
  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);
  const dayApts = useMemo(
    () => appointments.filter((a) => a.date === date && a.status !== "cancelled"),
    [appointments, date]
  );

  const { startMin, endMin } = useMemo(() => {
    const working = activeStaff.filter((s) => s.schedule.workDays.includes(dow));
    const pool = working.length ? working : activeStaff;
    let s = pool.length ? Math.min(...pool.map((x) => timeToMinutes(x.schedule.startTime))) : 9 * 60;
    let e = pool.length ? Math.max(...pool.map((x) => timeToMinutes(x.schedule.endTime))) : 20 * 60;
    for (const a of dayApts) {
      s = Math.min(s, timeToMinutes(a.time));
      e = Math.max(e, timeToMinutes(a.time) + a.durationMinutes);
    }
    return { startMin: Math.floor(s / 60) * 60, endMin: Math.ceil(e / 60) * 60 };
  }, [activeStaff, dayApts, dow]);

  const hours: number[] = [];
  for (let m = startMin; m < endMin; m += 60) hours.push(m);
  const height = ((endMin - startMin) / 60) * HOUR_PX;

  const nowRef = useRef<HTMLDivElement>(null);
  const isToday = date === todayIso;
  const [nowMin, setNowMin] = useState(currentMinutes);
  useEffect(() => {
    const t = window.setInterval(() => setNowMin(currentMinutes()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const showNow = isToday && nowMin >= startMin && nowMin <= endMin;

  useEffect(() => {
    if (showNow) nowRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [showNow]);

  if (activeStaff.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted flex flex-col items-center gap-3">
        <Icon3D name="woman" size={48} />
        هنوز متخصصی تعریف نشده. از بخش «متخصص‌ها» اولین نفر را اضافه کنید تا تقویم ساخته شود.
      </div>
    );
  }

  const handleEmpty = (st: Staff, e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const m = startMin + Math.floor(y / PX_PER_MIN / slotMinutes) * slotMinutes;
    onEmptySlot(st.id, minutesToTime(m));
  };

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-x-auto">
      <div style={{ minWidth: GUTTER + activeStaff.length * 104 }}>
        {/* سرستون‌ها */}
        <div className="flex border-b border-line">
          <div className="shrink-0" style={{ width: GUTTER }} />
          {activeStaff.map((st) => {
            const off = !st.schedule.workDays.includes(dow);
            const count = dayApts.filter((a) => a.staffId === st.id).length;
            return (
              <div key={st.id} className="flex-1 min-w-0 px-2 py-2.5 flex items-center gap-2 border-r border-line">
                <span className="w-8 h-8 rounded-full bg-blush text-brand text-sm font-bold flex items-center justify-center shrink-0">
                  {st.name.trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-ink truncate">{st.name}</div>
                  <div className="text-[11px] text-faint">
                    {off ? "تعطیل" : count ? `${toPersianDigits(count)} نوبت` : "آزاد"}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* بدنه */}
        <div className="flex relative" style={{ height }}>
          <div className="shrink-0 relative" style={{ width: GUTTER }}>
            {hours.map((m) => (
              <div
                key={m}
                className="absolute right-0 left-0 text-[11px] text-faint text-center -translate-y-2"
                style={{ top: (m - startMin) * PX_PER_MIN }}
              >
                {m === startMin ? "" : toPersianDigits(minutesToTime(m))}
              </div>
            ))}
          </div>

          {activeStaff.map((st) => {
            const off = !st.schedule.workDays.includes(dow);
            const sStart = timeToMinutes(st.schedule.startTime);
            const sEnd = timeToMinutes(st.schedule.endTime);
            return (
              <div
                key={st.id}
                role="presentation"
                data-staff-col={st.name}
                onClick={(e) => !off && handleEmpty(st, e)}
                className={`flex-1 min-w-0 relative border-r border-line ${off ? "bg-mist" : "cursor-pointer"}`}
              >
                {/* خط ساعت‌ها */}
                {hours.map((m) => (
                  <div
                    key={m}
                    className="absolute inset-x-0 border-t border-line pointer-events-none"
                    style={{ top: (m - startMin) * PX_PER_MIN }}
                  />
                ))}
                {/* بیرون از ساعت کاری */}
                {!off && sStart > startMin && (
                  <div className="absolute inset-x-0 top-0 bg-mist/80 pointer-events-none" style={{ height: (sStart - startMin) * PX_PER_MIN }} />
                )}
                {!off && sEnd < endMin && (
                  <div className="absolute inset-x-0 bottom-0 bg-mist/80 pointer-events-none" style={{ height: (endMin - sEnd) * PX_PER_MIN }} />
                )}

                {dayApts
                  .filter((a) => a.staffId === st.id)
                  .map((a) => {
                    const top = (timeToMinutes(a.time) - startMin) * PX_PER_MIN;
                    const h = Math.max(a.durationMinutes * PX_PER_MIN - 2, 30);
                    const srv = services.find((s) => s.id === a.serviceId);
                    const meta = CAL_STATUS[a.status];
                    const kind = BEAUTY_META[beautyKind(srv?.category, srv?.name)];
                    const end = minutesToTime(timeToMinutes(a.time) + a.durationMinutes);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onOpen(a)}
                        aria-label={`${a.customerName}، ${srv?.name ?? ""}، ساعت ${toPersianDigits(a.time)}، ${meta.label}`}
                        className={`${kind.tone} tone-block absolute inset-x-1 rounded-xl border-r-[3px] px-2 py-1.5 text-right overflow-hidden cursor-pointer hover:brightness-[0.97] text-ink ${
                          a.status === "pending" ? "outline-2 outline-dashed outline-amber-500 -outline-offset-2" : ""
                        } ${a.status === "completed" ? "opacity-70" : ""}`}
                        style={{ top: top + 1, height: h }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon3D name={kind.icon} size={h > 40 ? 20 : 16} />
                          <span className="text-xs font-bold truncate flex-1">{a.customerName}</span>
                          {a.status === "pending" && <Icon3D name="hourglass-not-done" size={14} />}
                          {a.status === "completed" && <Icon3D name="check-mark-button" size={14} />}
                          {a.source === "online" && <Globe className="w-3 h-3 shrink-0 opacity-60" aria-hidden />}
                        </div>
                        {h > 44 && <div className="text-[11px] truncate text-muted mt-0.5">{srv?.name}</div>}
                        {h > 62 && (
                          <div className="text-[11px] text-muted">
                            {toPersianDigits(a.time)}–{toPersianDigits(end)}
                          </div>
                        )}
                      </button>
                    );
                  })}
              </div>
            );
          })}

          {showNow && (
            <div
              ref={nowRef}
              className="absolute left-0 border-t-2 border-rose-500 pointer-events-none z-10"
              style={{ top: (nowMin - startMin) * PX_PER_MIN, right: GUTTER }}
            >
              <span className="absolute -right-1.5 -top-[5px] w-2 h-2 rounded-full bg-rose-500" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
