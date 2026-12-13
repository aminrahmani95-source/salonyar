"use client";

import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Lock, Menu, Plus } from "lucide-react";
import { Sheet } from "./Sheet";
import { toPersianDigits } from "@/lib/format";
import { Icon3D, type Icon3DName } from "./Icon3D";

export interface ShellNavItem {
  id: string;
  label: string;
  /** نام کوتاه برای نوار پایین گوشی */
  short?: string;
  icon: LucideIcon;
  /** آیکون رنگی (اگر باشد به‌جای آیکون خطی نشان داده می‌شود) */
  emoji?: Icon3DName;
  badge?: number;
  locked?: boolean;
}

interface AppShellProps {
  /** لوگو و نام (بالای منوی کناری و نوار بالای گوشی) */
  brand: ReactNode;
  /** نام کوتاه برای نوار بالای گوشی */
  brandShort?: ReactNode;
  nav: ShellNavItem[];
  /** کدام بخش‌ها در نوار پایین گوشی باشند (حداکثر ۴؛ بقیه در «بیشتر») */
  bottomIds: string[];
  active: string;
  onSelect: (id: string) => void;
  /** دکمه‌ی اصلی (مثلاً «نوبت جدید») */
  primaryAction?: { label: string; onClick: () => void; disabled?: boolean };
  /** دکمه‌های کوچک بالای صفحه (تم، خروج و …) */
  headerActions?: ReactNode;
  /** پایین منوی کناری / داخل «بیشتر» (سهمیه، پشتیبان و …) */
  footer?: ReactNode;
  /** نوار بالای محتوا (مثلاً پیام دمو) */
  banner?: ReactNode;
  children: ReactNode;
}

/**
 * پوسته‌ی برنامه:
 * - کامپیوتر: منوی کناری ثابت در سمت راست
 * - گوشی: نوار بالا + نوار پایین با دکمه‌ی اصلی وسط و «بیشتر»
 */
export function AppShell({
  brand,
  brandShort,
  nav,
  bottomIds,
  active,
  onSelect,
  primaryAction,
  headerActions,
  footer,
  banner,
  children,
}: AppShellProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const current = nav.find((n) => n.id === active);
  const bottom = bottomIds.map((id) => nav.find((n) => n.id === id)).filter(Boolean) as ShellNavItem[];
  const half = Math.ceil(bottom.length / 2);
  const inMore = !bottomIds.includes(active);

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      {/* منوی کناری (کامپیوتر) */}
      <aside className="hidden lg:flex no-print w-64 shrink-0 flex-col border-l border-line bg-surface h-dvh sticky top-0">
        <div className="px-4 pt-5 pb-4">{brand}</div>
        {primaryAction && (
          <div className="px-4 pb-3">
            <button
              type="button"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
              className="w-full h-10 rounded-lg bg-brand-fill text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" aria-hidden />
              {primaryAction.label}
            </button>
          </div>
        )}
        <nav aria-label="بخش‌ها" className="px-2 flex-1 overflow-y-auto space-y-0.5">
          {nav.map((item) => (
            <NavButton key={item.id} item={item} active={active} onPick={onSelect} />
          ))}
        </nav>
        {footer && <div className="border-t border-line p-4 space-y-3">{footer}</div>}
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* نوار بالا */}
        <header className="no-print sticky top-0 z-20 bg-surface/95 backdrop-blur border-b border-line">
          <div className="h-14 px-4 lg:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden shrink-0">{brandShort ?? brand}</div>
              <h1 className="text-base font-bold text-ink truncate">{current?.label}</h1>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">{headerActions}</div>
          </div>
        </header>

        {banner}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-6 py-4 lg:py-6 pb-28 lg:pb-10">
          {children}
        </main>
      </div>

      {/* نوار پایین (گوشی و تبلت) */}
      <nav
        aria-label="بخش‌های اصلی"
        className="lg:hidden no-print fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]"
      >
        <div className="h-16 grid grid-flow-col auto-cols-fr items-center">
          {bottom.slice(0, half).map((item) => (
            <BottomTab key={item.id} item={item} on={item.id === active} onPick={onSelect} />
          ))}
          {primaryAction && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={primaryAction.onClick}
                disabled={primaryAction.disabled}
                aria-label={primaryAction.label}
                className="w-12 h-12 rounded-2xl bg-brand-fill text-white flex items-center justify-center cursor-pointer active:scale-95 transition disabled:opacity-50"
              >
                <Plus className="w-6 h-6" aria-hidden />
              </button>
            </div>
          )}
          {bottom.slice(half).map((item) => (
            <BottomTab key={item.id} item={item} on={item.id === active} onPick={onSelect} />
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-current={inMore ? "page" : undefined}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
              inMore ? "text-brand font-bold" : "text-muted"
            }`}
          >
            <span className={`h-8 px-3 rounded-full flex items-center justify-center ${inMore ? "bg-blush" : ""}`}>
              <Menu className="w-5 h-5" aria-hidden />
            </span>
            بیشتر
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="همه‌ی بخش‌ها">
        <div className="space-y-0.5">
          {nav.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={active}
              onPick={(id) => {
                setMoreOpen(false);
                onSelect(id);
              }}
            />
          ))}
        </div>
        {footer && <div className="mt-4 pt-4 border-t border-line space-y-3">{footer}</div>}
      </Sheet>
    </div>
  );
}

function BottomTab({ item, on, onPick }: { item: ShellNavItem; on: boolean; onPick: (id: string) => void }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={() => onPick(item.id)}
      aria-current={on ? "page" : undefined}
      className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
        on ? "text-brand font-bold" : "text-muted"
      }`}
    >
      <span className={`h-8 px-3 rounded-full flex items-center justify-center transition ${on ? "bg-blush" : ""}`}>
        {item.emoji ? (
          <Icon3D name={item.emoji} size={22} className={on ? "" : "opacity-80 grayscale-[35%]"} />
        ) : (
          <Icon className="w-5 h-5" aria-hidden />
        )}
      </span>
      {item.short ?? item.label}
      {!!item.badge && (
        <span className="absolute top-2 left-1/2 -translate-x-[-10px] min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
          {toPersianDigits(item.badge)}
        </span>
      )}
    </button>
  );
}

function NavButton({ item, active, onPick }: { item: ShellNavItem; active: string; onPick: (id: string) => void }) {
  const Icon = item.icon;
  const on = item.id === active;
  return (
    <button
      type="button"
      onClick={() => onPick(item.id)}
      aria-current={on ? "page" : undefined}
      className={`w-full flex items-center gap-3 px-3 h-11 rounded-xl text-sm transition cursor-pointer ${
        on ? "bg-blush text-brand font-bold" : "text-ink-2 hover:bg-mist"
      }`}
    >
      {item.emoji ? <Icon3D name={item.emoji} size={22} /> : <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden />}
      <span className="flex-1 text-right truncate">{item.label}</span>
      {item.locked && <Lock className="w-3.5 h-3.5 text-faint" aria-label="قفل" />}
      {!!item.badge && (
        <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold flex items-center justify-center">
          {toPersianDigits(item.badge)}
        </span>
      )}
    </button>
  );
}
