import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  CreditCard,
  Layers,
  LogIn,
  QrCode,
  Shield,
  Sparkles,
} from "lucide-react";
import { salonPublicHref } from "@/lib/paths";

export default function PlatformHomePage() {
  return (
    <div className="min-h-dvh bg-[#FCF8F7] text-[#26131B] flex flex-col justify-between relative overflow-x-clip">
      {/* Subtle Silk Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-80"
        style={{
          background:
            "radial-gradient(circle at 80% 15%, rgba(248, 236, 240, 0.95), transparent 55%), radial-gradient(circle at 18% 12%, rgba(243, 230, 216, 0.75), transparent 50%)",
        }}
      />

      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-[#FCF8F7]/85 backdrop-blur-md border-b border-[#EDE2DF]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2D111C] via-[#6E223B] to-[#8B324F] text-[#F3E6D8] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(139,50,79,0.5)]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="font-black text-base text-[#26131B] tracking-tight">سالن‌یار</div>
              <div className="text-[11px] text-[#6E5A62]">
                پلتفرم لوکس مدیریت و رزرواسیون سالن‌های زیبایی
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-xl border border-[#EDE2DF] bg-white/90 hover:bg-[#F8ECF0]/60 text-[#26131B] text-xs font-bold transition"
            >
              ورود مدیر سالن
            </Link>
            <Link
              href="/plans"
              className="px-4 py-2 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 text-white text-xs font-bold transition shadow-[0_8px_20px_-8px_rgba(139,50,79,0.55)]"
            >
              تعرفه‌ها و خرید
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-14 w-full">
        {/* Editorial Hero + Interactive Preview Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Editorial Copy */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-right">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold bg-[#F8ECF0] text-[#8B324F] px-3.5 py-1.5 rounded-full border border-[#E7CED6]">
              <span className="w-2 h-2 rounded-full bg-[#C69C6D]" />
              <span>طراحی‌شده ویژه آرایشگاه‌ها و کلینیک‌های زیبایی بانوان</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[#26131B] leading-[1.22]">
              تجربه لوکس نوبت‌دهی؛{" "}
              <span className="text-[#8B324F]">در تراز زیباییِ برند سالن شما</span>
            </h1>

            <p className="text-sm sm:text-[15px] text-[#6E5A62] leading-relaxed max-w-xl mx-auto lg:mx-0">
              از دفتر نوبت دیجیتال برای پذیرش تلفنی و حضوری تا صفحه رزرو آنلاین اختصاصی با پوستر
              QR، پرونده مشتریان و یادآوری هوشمند موعد ترمیم — دقیقاً به اندازه نیاز سالن شما.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                href="/plans"
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-l from-[#8B324F] to-[#4E192B] hover:opacity-95 text-white text-sm font-bold transition flex items-center gap-2 shadow-[0_14px_30px_-10px_rgba(139,50,79,0.55)]"
              >
                <span>مشاهده و مقایسه پلن‌ها</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <Link
                href={`${salonPublicHref("rosegold")}&demo=1`}
                className="px-6 py-3.5 rounded-2xl bg-white border border-[#EDE2DF] hover:border-[#C69C6D] text-[#26131B] text-sm font-bold transition shadow-[0_8px_24px_-12px_rgba(38,19,27,0.12)]"
              >
                مشاهده دموی زنده رزرو
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2 text-xs text-[#6E5A62]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#C69C6D]" />
                راه‌اندازی با لوگو و رنگ برند سالن
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#C69C6D]" />
                شیفت مجزا برای هر متخصص
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#C69C6D]" />
                بدون کارمزد به ازای هر نوبت
              </span>
            </div>
          </div>

          {/* Editorial Digital Salon Pass / QR Booking Preview Card */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md">
              {/* Soft Champagne backdrop card */}
              <div
                aria-hidden="true"
                className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-[#F8ECF0] via-[#F3E6D8]/70 to-transparent blur-sm -rotate-2"
              />

              <div className="relative rounded-3xl bg-white border border-[#EDE2DF] shadow-[0_22px_55px_-18px_rgba(38,19,27,0.2)] overflow-hidden">
                {/* Velvet Plum Salon Card Header */}
                <div className="bg-gradient-to-br from-[#2D111C] via-[#451729] to-[#6E223B] text-white p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#F3E6D8] text-[#2D111C] font-black text-base flex items-center justify-center shadow-sm">
                        ر
                      </div>
                      <div>
                        <div className="font-extrabold text-sm">سالن زیبایی رزگلد</div>
                        <div className="text-[11px] text-[#E6CED7]">
                          استودیو تخصصی مو، ناخن و اسکین‌کر
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/12 text-[#F3E6D8] border border-[#C69C6D]/40">
                      پاس رزرو آنلاین
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
                      <div className="text-[10px] text-[#E6CED7]">خدمت انتخابی</div>
                      <div className="text-xs font-bold mt-0.5">بالیاژ و احیای مو</div>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
                      <div className="text-[10px] text-[#E6CED7]">متخصص</div>
                      <div className="text-xs font-bold mt-0.5">سارا رضایی</div>
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3 bg-[#FCF8F7] border border-[#EDE2DF] rounded-2xl p-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#F8ECF0] text-[#8B324F] flex items-center justify-center">
                        <CalendarCheck2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E5A62]">زمان تاییدشده نوبت</div>
                        <div className="text-xs font-extrabold text-[#26131B] mt-0.5">
                          پنج‌شنبه • ساعت ۱۶:۳۰
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                      تایید قطعی
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7] flex items-center justify-center text-[#2D111C]">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#26131B]">پوستر QR اختصاصی</div>
                        <div className="text-[11px] text-[#6E5A62] flex items-center gap-1 mt-0.5">
                          <BellRing className="w-3 h-3 text-[#C69C6D]" />
                          <span>یادآور ترمیم خودکار: ۴۵ روز بعد</span>
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`${salonPublicHref("rosegold")}&demo=1`}
                      className="px-3 py-1.5 rounded-xl bg-[#F8ECF0] hover:bg-[#8B324F] text-[#8B324F] hover:text-white text-[11px] font-bold transition shrink-0"
                    >
                      امتحان کنید
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Crisp Route Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/plans"
            className="bg-white rounded-3xl p-5 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] hover:border-[#8B324F] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#F8ECF0] text-[#8B324F] flex items-center justify-center group-hover:bg-[#8B324F] group-hover:text-white transition">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#26131B]">پلن‌ها و مقایسه</h2>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C69C6D] opacity-0 group-hover:opacity-100 transition" />
              </div>
              <p className="text-xs text-[#6E5A62] mt-1 leading-relaxed">
                بررسی پلن‌ها، مقایسه امکانات و ساخت پلن اختصاصی سالن
              </p>
            </div>
          </Link>

          <Link
            href="/checkout"
            className="bg-white rounded-3xl p-5 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] hover:border-[#8B324F] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#F3E6D8]/70 text-[#8B5E34] flex items-center justify-center group-hover:bg-[#2D111C] group-hover:text-[#F3E6D8] transition">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#26131B]">ثبت و پیگیری سفارش</h2>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C69C6D] opacity-0 group-hover:opacity-100 transition" />
              </div>
              <p className="text-xs text-[#6E5A62] mt-1 leading-relaxed">
                پرداخت اشتراک، ثبت کد رهگیری و پیگیری وضعیت فعال‌سازی
              </p>
            </div>
          </Link>

          <Link
            href="/demo"
            className="bg-white rounded-3xl p-5 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] hover:border-[#8B324F] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#F8ECF0] text-[#8B324F] flex items-center justify-center group-hover:bg-[#8B324F] group-hover:text-white transition">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#26131B]">دموی زنده دفتر سالن</h2>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C69C6D] opacity-0 group-hover:opacity-100 transition" />
              </div>
              <p className="text-xs text-[#6E5A62] mt-1 leading-relaxed">
                بازدید از محیط کامل پنل مدیریت و دفتر نوبت بدون نیاز به ثبت‌نام
              </p>
            </div>
          </Link>

          <Link
            href="/login"
            className="bg-white rounded-3xl p-5 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] hover:border-[#8B324F] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#F8ECF0] text-[#8B324F] flex items-center justify-center group-hover:bg-[#8B324F] group-hover:text-white transition">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#26131B]">ورود مدیران و پذیرش</h2>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C69C6D] opacity-0 group-hover:opacity-100 transition" />
              </div>
              <p className="text-xs text-[#6E5A62] mt-1 leading-relaxed">
                ورود با شماره موبایل و رمز عبور به پنل اختصاصی سالن
              </p>
            </div>
          </Link>

          <Link
            href={`${salonPublicHref("rosegold")}&demo=1`}
            className="bg-white rounded-3xl p-5 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] hover:border-[#8B324F] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#F3E6D8]/70 text-[#8B5E34] flex items-center justify-center group-hover:bg-[#2D111C] group-hover:text-[#F3E6D8] transition">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#26131B]">دموی رزرو مشتری</h2>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C69C6D] opacity-0 group-hover:opacity-100 transition" />
              </div>
              <p className="text-xs text-[#6E5A62] mt-1 leading-relaxed">
                مشاهده تجربه مشتری هنگام اسکن QR کد سالن رزگلد
              </p>
            </div>
          </Link>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#EDE2DF] bg-white/80 backdrop-blur-sm py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6E5A62]">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C69C6D]" />
            <span>سالن‌یار — سیستم مدیریت هوشمند آرایشگاه‌های زنانه</span>
          </span>
          <Link
            href="/super-admin"
            className="flex items-center gap-1.5 hover:text-[#8B324F] font-semibold transition"
          >
            <Shield className="w-3.5 h-3.5 text-[#C69C6D]" />
            <span>ورود مدیر سیستم مادر</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
