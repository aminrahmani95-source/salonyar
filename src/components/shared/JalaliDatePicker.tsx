"use client";

import { useId, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { PERSIAN_WEEKDAYS, toPersianDigits } from "@/lib/format";
import {
  JALALI_MONTHS,
  isoToJalali,
  jalaliMonthLength,
  jalaliMonthTitle,
  jalaliToIso,
  todayIsoLocal,
  weekdayOfIso,
} from "@/lib/jalali";

// ستون‌های تقویم از شنبه شروع می‌شوند
const WEEK_HEAD = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
/** Date.getDay (۰=یکشنبه) ← ستون تقویم (۰=شنبه) */
const column = (dow: number) => (dow + 1) % 7;

/** «دوشنبه ۲۳ آذر ۱۴۰۵» — دستی ساخته می‌شود تا در همه‌ی مرورگرها یکسان باشد */
function formatLong(iso: string): string {
  const [jy, jm, jd] = isoToJalali(iso);
  const wd = PERSIAN_WEEKDAYS.find((w) => w.day === weekdayOfIso(iso))?.label ?? "";
  return `${wd} ${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
}

interface Props {
  /** تاریخ انتخاب‌شده به‌صورت میلادی YYYY-MM-DD (همان چیزی که سرور می‌خواهد) */
  value: string;
  onChange: (iso: string) => void;
  /** کمترین تاریخ مجاز (YYYY-MM-DD) */
  min?: string;
  label: string;
  required?: boolean;
}

/** انتخاب تاریخ با تقویم شمسی؛ مقدار ذخیره‌شده همچنان میلادی است. */
export function JalaliDatePicker({ value, onChange, min, label, required }: Props) {
  const id = useId();
  const today = todayIsoLocal();
  const start = value || min || today;
  const [open, setOpen] = useState(false);
  const [[viewY, viewM], setView] = useState<[number, number]>(() => {
    const [y, m] = isoToJalali(start);
    return [y, m];
  });

  const days = jalaliMonthLength(viewY, viewM);
  const firstCol = column(weekdayOfIso(jalaliToIso(viewY, viewM, 1)));
  const cells: (string | null)[] = Array.from({ length: firstCol }, () => null);
  for (let d = 1; d <= days; d++) cells.push(jalaliToIso(viewY, viewM, d));

  const move = (delta: number) => {
    setView(([y, m]) => {
      const idx = y * 12 + (m - 1) + delta;
      return [Math.floor(idx / 12), (idx % 12) + 1];
    });
  };

  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const openPicker = () => {
    const [y, m] = isoToJalali(value || min || today);
    setView([y, m]);
    setOpen((o) => !o);
  };

  const tomorrow = (() => {
    const [y, m, d] = today.split("-").map(Number);
    const t = new Date(y, m - 1, d + 1, 12);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  })();

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold text-muted mb-1">
        {label}
        {required ? " *" : ""}
      </label>
      <button
        id={id}
        type="button"
        onClick={openPicker}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-line bg-surface text-sm text-ink hover:border-[#C69C6D] transition cursor-pointer"
      >
        <span className={value ? "" : "text-faint"}>{value ? formatLong(value) : "انتخاب تاریخ"}</span>
        <CalendarDays className="w-4 h-4 text-brand shrink-0" aria-hidden />
      </button>
      {/* برای اعتبارسنجی فرم: اگر تاریخ لازم است و خالی است، فرم ارسال نمی‌شود */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
          onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity("لطفاً تاریخ را انتخاب کنید.")}
          onInput={(e) => (e.target as HTMLInputElement).setCustomValidity("")}
        />
      )}

      {open && (
        <div className="mt-2 rounded-2xl border border-line bg-surface p-3 shadow-[var(--card-shadow)]">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="ماه قبل"
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-mist text-ink-2 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="text-sm font-extrabold text-ink" aria-live="polite">
              {toPersianDigits(jalaliMonthTitle(viewY, viewM))}
            </div>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="ماه بعد"
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-mist text-ink-2 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label="تقویم">
            {WEEK_HEAD.map((w) => (
              <div key={w} className="text-xs font-bold text-faint py-1" aria-hidden>
                {w}
              </div>
            ))}
            {cells.map((iso, i) => {
              if (!iso) return <div key={`e${i}`} />;
              const disabled = !!min && iso < min;
              const selected = iso === value;
              const isToday = iso === today;
              const dayNum = isoToJalali(iso)[2];
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(iso)}
                  aria-label={formatLong(iso)}
                  aria-pressed={selected}
                  className={`h-10 rounded-xl text-sm font-bold transition ${
                    selected
                      ? "bg-brand-fill text-white"
                      : disabled
                        ? "text-faint/50 cursor-not-allowed"
                        : `text-ink hover:bg-blush cursor-pointer ${isToday ? "ring-1 ring-brand" : ""}`
                  }`}
                >
                  {toPersianDigits(dayNum)}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 mt-3">
            {[
              { iso: today, label: "امروز" },
              { iso: tomorrow, label: "فردا" },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={!!min && q.iso < min}
                onClick={() => pick(q.iso)}
                className="flex-1 py-2 rounded-xl bg-blush hover:bg-blush-strong text-ink-2 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
