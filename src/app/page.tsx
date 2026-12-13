import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { salonPublicHref } from "@/lib/paths";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { BrandMark } from "@/components/shared/BrandMark";
import { Icon3D, type Icon3DName } from "@/components/shared/Icon3D";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { BEAUTY_META, type BeautyKind } from "@/lib/beauty";

const FEATURES: { icon: Icon3DName; title: string; text: string }[] = [
  {
    icon: "spiral-calendar",
    title: "تقویم روزانه برای هر متخصص",
    text: "همه‌ی نوبت‌های روز را ستون‌به‌ستون می‌بینید. روی جای خالی بزنید و نوبت تلفنی را در چند ثانیه ثبت کنید.",
  },
  {
    icon: "mobile-phone",
    title: "صفحه‌ی رزرو با لینک و QR",
    text: "مشتری بدون نصب برنامه و بدون ثبت‌نام، خدمت و ساعت را انتخاب می‌کند. لینک را در اینستاگرام بگذارید یا QR را چاپ کنید.",
  },
  {
    icon: "bell",
    title: "پرونده‌ی مشتری و یادآوری ترمیم",
    text: "سابقه‌ی هر مشتری کنار نوبتش است و وقتی موعد ترمیم ناخن یا رنگ ریشه رسید، فهرستش آماده است.",
  },
  {
    icon: "light-bulb",
    title: "روی گوشی و کامپیوتر",
    text: "پذیرش پشت کامپیوتر کار می‌کند و مدیر از گوشی؛ با حالت روشن و تیره، و اگر اینترنت قطع شد کارها صف می‌شوند.",
  },
];

/** پیش‌نمایش ساده‌ی تقویم سالن (همان ظاهر واقعی برنامه) */
function CalendarPreview() {
  const cols = [
    { name: "سارا", items: [{ top: 8, h: 26, who: "نگار · رنگ مو", kind: "hair" as BeautyKind }] },
    {
      name: "مریم",
      items: [
        { top: 0, h: 18, who: "پریسا · فیشیال", kind: "skin" as BeautyKind },
        { top: 44, h: 16, who: "شیما · مانیکور", kind: "nail" as BeautyKind },
      ],
    },
    { name: "نیلوفر", items: [{ top: 22, h: 20, who: "الهام · لیفت مژه", kind: "brow" as BeautyKind }] },
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden" aria-hidden>
      <div className="flex items-center justify-between px-4 h-12 border-b border-line">
        <span className="text-sm font-bold text-ink">یکشنبه ۲۲ آذر</span>
        <span className="h-8 px-3 rounded-lg bg-brand-fill text-white text-xs font-bold flex items-center">نوبت جدید</span>
      </div>
      <div className="flex border-b border-line text-xs">
        <div className="w-10 shrink-0" />
        {cols.map((c) => (
          <div key={c.name} className="flex-1 px-2 py-2 border-r border-line flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-full bg-mist text-ink-2 font-bold flex items-center justify-center">{c.name[0]}</span>
            <span className="font-bold text-ink">{c.name}</span>
          </div>
        ))}
      </div>
      <div className="flex h-64">
        <div className="w-10 shrink-0 relative text-[11px] text-faint">
          {["۱۱", "۱۲", "۱۳", "۱۴", "۱۵"].map((h, i) => (
            <span key={h} className="absolute inset-x-0 text-center" style={{ top: `${(i + 1) * 16 - 3}%` }}>
              {h}
            </span>
          ))}
        </div>
        {cols.map((c) => (
          <div key={c.name} className="flex-1 relative border-r border-line">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: `${i * 16}%` }} />
            ))}
            {c.items.map((it) => (
              <div
                key={it.who}
                className={`${BEAUTY_META[it.kind].tone} tone-block absolute inset-x-1 rounded-xl border-r-[3px] px-1.5 py-1 text-[11px] font-bold text-ink overflow-hidden flex items-start gap-1`}
                style={{ top: `${it.top + 2}%`, height: `${it.h}%` }}
              >
                <Icon3D name={BEAUTY_META[it.kind].icon} size={16} />
                <span className="truncate">{it.who}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PlatformHomePage() {
  const demoBooking = `${salonPublicHref("rosegold")}&demo=1`;
  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <header className="sticky top-0 z-20 bg-canvas/90 backdrop-blur border-b border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5" aria-label="سالن‌یار، صفحه‌ی اصلی">
            <BrandMark />
            <span className="font-bold text-lg text-ink">سالن‌یار</span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-muted" aria-label="پیوندهای اصلی">
            <a href="#features" className="hover:text-ink">امکانات</a>
            <Link href="/plans" className="hover:text-ink">تعرفه‌ها</Link>
            <Link href="/demo" className="hover:text-ink">دموی دفتر سالن</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className="h-9 px-3 rounded-lg text-sm font-bold text-ink-2 hover:bg-mist flex items-center">
              ورود
            </Link>
            <Link href="/plans" className="h-9 px-4 rounded-lg bg-brand-fill text-white text-sm font-bold flex items-center">
              شروع
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-14 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div className="space-y-6">
            <p className="text-sm font-bold text-brand">نوبت‌دهی برای آرایشگاه‌ها و کلینیک‌های زیبایی</p>
            <h1 className="text-[2rem] sm:text-5xl font-bold leading-[1.25] text-ink">
              نوبت‌های سالن‌تان،
              <br />
              مرتب و یک‌جا.
            </h1>
            <p className="text-base text-muted leading-8 max-w-lg">
              دفتر کاغذی و پیام‌های پراکنده را کنار بگذارید. نوبت‌های تلفنی و آنلاین در یک تقویم جمع می‌شوند و
              هر متخصص برنامه‌ی خودش را دارد.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/demo" className="h-12 px-6 rounded-xl bg-brand-fill text-white text-sm font-bold flex items-center gap-2">
                دفتر سالن را امتحان کنید
                <ArrowLeft className="w-4 h-4" aria-hidden />
              </Link>
              <Link href={demoBooking} className="h-12 px-6 rounded-xl border border-line bg-surface text-sm font-bold text-ink flex items-center hover:bg-mist">
                صفحه‌ی رزرو مشتری
              </Link>
            </div>
            <p className="text-xs text-faint">دمو بدون ثبت‌نام است و چیزی ذخیره نمی‌شود.</p>
            <div className="flex flex-wrap gap-4 pt-2" aria-label="خدمات قابل رزرو">
              {(["nail", "hair", "skin", "brow", "makeup", "spa"] as BeautyKind[]).map((k) => (
                <div key={k} className="flex flex-col items-center gap-1.5 w-16">
                  <CategoryIcon kind={k} size={52} />
                  <span className="text-xs text-muted text-center leading-tight">{BEAUTY_META[k].label}</span>
                </div>
              ))}
            </div>
          </div>
          <CalendarPreview />
        </section>

        <section id="features" className="border-t border-line bg-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-3 gap-10">
            <div>
              <h2 className="text-2xl font-bold text-ink leading-snug">آنچه هر روز در سالن لازم دارید</h2>
              <p className="text-sm text-muted mt-3 leading-7">
                فقط امکاناتی که به کار سالن می‌آید؛ بقیه را هر وقت لازم شد به پلن‌تان اضافه کنید.
              </p>
            </div>
            <ol className="lg:col-span-2 grid sm:grid-cols-2 gap-x-10 gap-y-9">
              {FEATURES.map((f) => (
                <li key={f.title} className="space-y-2">
                  <span className="w-14 h-14 rounded-2xl bg-mist flex items-center justify-center">
                    <Icon3D name={f.icon} size={34} />
                  </span>
                  <h3 className="text-base font-bold text-ink">{f.title}</h3>
                  <p className="text-sm text-muted leading-7">{f.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="rounded-2xl bg-[#1E1216] text-white px-6 sm:px-10 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <Icon3D name="gem-stone" size={40} />
              <h2 className="text-xl sm:text-2xl font-bold">پلن مناسب سالن‌تان را بسازید</h2>
              <p className="text-sm text-white/70">قیمت به تومان و ماهانه؛ هر امکانی را جدا اضافه یا کم کنید.</p>
            </div>
            <Link href="/plans" className="h-12 px-6 rounded-xl bg-white text-[#1E1216] text-sm font-bold flex items-center gap-2 shrink-0 w-fit">
              دیدن تعرفه‌ها
              <ArrowLeft className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-muted">
          <span>سالن‌یار</span>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="پیوندهای پایین صفحه">
            <Link href="/plans" className="inline-block py-2.5 hover:text-ink">تعرفه‌ها</Link>
            <Link href="/checkout" className="inline-block py-2.5 hover:text-ink">پیگیری سفارش</Link>
            <Link href="/login" className="inline-block py-2.5 hover:text-ink">ورود مدیر سالن</Link>
            <Link href="/super-admin" className="inline-block py-2.5 hover:text-ink">مدیریت کل</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
