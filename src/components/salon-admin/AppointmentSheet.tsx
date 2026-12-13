"use client";

import { useState } from "react";
import type { Appointment, AppointmentStatus, Service, Staff } from "@/lib/types";
import { STATUS_META, formatPersianDate, formatPrice, toPersianDigits } from "@/lib/format";
import { minutesToTime, timeToMinutes } from "@/lib/scheduling";
import { Sheet } from "@/components/shared/Sheet";
import { Icon3D, type Icon3DName } from "@/components/shared/Icon3D";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { beautyKind } from "@/lib/beauty";

interface Props {
  apt: Appointment | null;
  onClose: () => void;
  services: Service[];
  staff: Staff[];
  appointments: Appointment[];
  onStatus: (id: string, status: AppointmentStatus) => void;
}

/** جزئیات یک نوبت + سابقه‌ی همان مشتری، با کارهای اصلی پایین برگه */
export function AppointmentSheet({ apt, onClose, services, staff, appointments, onStatus }: Props) {
  const [tab, setTab] = useState<"info" | "history">("info");
  const srv = apt ? services.find((s) => s.id === apt.serviceId) : undefined;
  const stf = apt ? staff.find((s) => s.id === apt.staffId) : undefined;
  const history = apt
    ? appointments
        .filter((a) => a.customerPhone === apt.customerPhone && a.id !== apt.id)
        .sort((x, y) => `${y.date} ${y.time}`.localeCompare(`${x.date} ${x.time}`))
    : [];
  const visits = apt
    ? appointments.filter((a) => a.customerPhone === apt.customerPhone && a.status === "completed").length
    : 0;

  const act = (status: AppointmentStatus) => {
    if (!apt) return;
    onStatus(apt.id, status);
    onClose();
  };

  const meta = apt ? STATUS_META[apt.status] : null;
  const end = apt ? minutesToTime(timeToMinutes(apt.time) + apt.durationMinutes) : "";

  const footer = apt && (
    <div className="flex gap-2">
      {apt.status === "pending" && (
        <button type="button" onClick={() => act("confirmed")} className="flex-1 h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer">
          تایید نوبت
        </button>
      )}
      {apt.status === "confirmed" && (
        <button type="button" onClick={() => act("completed")} className="flex-1 h-11 rounded-xl bg-brand-fill text-white text-sm font-bold cursor-pointer">
          انجام شد
        </button>
      )}
      {(apt.status === "completed" || apt.status === "cancelled") && (
        <button type="button" onClick={() => act("confirmed")} className="flex-1 h-11 rounded-xl border border-line text-ink-2 text-sm font-bold hover:bg-mist cursor-pointer">
          برگرداندن به «تایید شده»
        </button>
      )}
      {apt.status === "pending" && (
        <button type="button" onClick={() => act("completed")} className="h-11 px-4 rounded-xl border border-line text-ink-2 text-sm font-bold hover:bg-mist cursor-pointer">
          انجام شد
        </button>
      )}
      {apt.status !== "cancelled" && (
        <button type="button" onClick={() => act("cancelled")} className="h-11 px-4 rounded-xl border border-line text-rose-700 text-sm font-bold hover:bg-rose-50 cursor-pointer">
          لغو
        </button>
      )}
    </div>
  );

  return (
    <Sheet
      open={!!apt}
      onClose={() => {
        setTab("info");
        onClose();
      }}
      title={apt?.customerName ?? ""}
      subtitle={
        apt && (
          <span className="inline-flex items-center gap-2">
            <span dir="ltr">{apt.customerPhone}</span>
            <span aria-hidden>·</span>
            <span>{visits ? `${toPersianDigits(visits)} بار آمده` : "مشتری جدید"}</span>
          </span>
        )
      }
      footer={footer}
    >
      {apt && meta && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl bg-mist p-3">
            <CategoryIcon kind={beautyKind(srv?.category, srv?.name)} size={48} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-ink truncate">{srv?.name ?? "—"}</div>
              <div className="text-xs text-muted">
                {formatPersianDate(apt.date)} · {toPersianDigits(apt.time)} تا {toPersianDigits(end)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-bold ${meta.badgeClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </span>
            <a
              href={`tel:${apt.customerPhone}`}
              className="h-9 px-3 rounded-lg border border-line text-sm font-bold text-ink-2 hover:bg-mist inline-flex items-center gap-1.5"
            >
              <Icon3D name="telephone-receiver" size={18} />
              تماس
            </a>
          </div>

          <div role="tablist" aria-label="جزئیات نوبت" className="flex gap-5 border-b border-line">
            {(
              [
                { id: "info", label: "نوبت" },
                { id: "history", label: `سابقه (${toPersianDigits(history.length)})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`pb-2.5 -mb-px text-sm cursor-pointer border-b-2 ${
                  tab === t.id ? "border-ink text-ink font-bold" : "border-transparent text-muted"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "info" ? (
            <dl className="divide-y divide-line text-sm">
              {(
                [
                  ["متخصص", stf?.name ?? "—", "woman"],
                  ["مبلغ", formatPrice(apt.priceSnapshot), "money-bag"],
                  ["ثبت از", apt.source === "online" ? "رزرو آنلاین مشتری" : "دفتر سالن", apt.source === "online" ? "mobile-phone" : "spiral-notepad"],
                  ["کد پیگیری", apt.trackingCode, "receipt"],
                ] as [string, string, Icon3DName][]
              ).map(([k, v, ic]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-muted flex items-center gap-2">
                    <Icon3D name={ic} size={20} />
                    {k}
                  </dt>
                  <dd className="text-ink font-semibold text-left" dir={k === "کد پیگیری" ? "ltr" : undefined}>
                    {v}
                  </dd>
                </div>
              ))}
              {apt.notes && (
                <div className="py-2.5">
                  <dt className="text-muted mb-1">یادداشت</dt>
                  <dd className="text-ink bg-mist rounded-lg px-3 py-2">{apt.notes}</dd>
                </div>
              )}
            </dl>
          ) : history.length === 0 ? (
            <p className="text-sm text-muted py-6 text-center flex flex-col items-center gap-2">
              <Icon3D name="party-popper" size={40} />
              این اولین نوبت این مشتری است.
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {history.map((h) => {
                const hs = services.find((s) => s.id === h.serviceId);
                const hm = STATUS_META[h.status];
                return (
                  <li key={h.id} className="py-2.5 flex items-center justify-between gap-3">
                    <CategoryIcon kind={beautyKind(hs?.category, hs?.name)} size={34} rounded="rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="text-ink font-semibold truncate">{hs?.name ?? "—"}</div>
                      <div className="text-xs text-muted">
                        {formatPersianDate(h.date)} · {toPersianDigits(h.time)}
                      </div>
                    </div>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold shrink-0 ${hm.badgeClass}`}>{hm.label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}
