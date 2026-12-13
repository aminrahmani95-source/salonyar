"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { LoginForm } from "@/components/shared/LoginForm";
import { salonAdminHref } from "@/lib/paths";
import type { Session } from "@/lib/types";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { Icon3D } from "@/components/shared/Icon3D";

export default function SalonLoginPage() {
  const router = useRouter();

  function goToPanel(session: Session) {
    if (session.role === "super_admin") router.push("/super-admin/");
    else if (session.salonSlug) router.push(salonAdminHref(session.salonSlug));
  }

  return (
    <div className="min-h-dvh bg-canvas silk-ambient flex flex-col justify-between px-4 py-6">
      <header className="max-w-md w-full mx-auto flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface/90 hover:bg-blush/60 text-xs font-bold text-ink transition"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>بازگشت به صفحه اصلی</span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="w-full max-w-md mx-auto bg-surface rounded-2xl p-7 sm:p-8 border border-line space-y-6 my-8">
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <Icon3D name="key" size={56} />
          </div>
          <h1 className="text-lg font-bold text-ink">ورود مدیر و پذیرش سالن</h1>
          <p className="text-xs text-muted leading-relaxed">
            شماره موبایل و رمز عبوری را که پشتیبانی به شما داده وارد کنید.
          </p>
        </div>

        <LoginForm submitLabel="ورود به دفتر نوبت سالن" onSuccess={goToPanel} />

        <div className="pt-4 border-t border-line text-center space-y-2 text-[11px] text-muted">
          <div>
            هنوز سالن ندارید؟{" "}
            <Link href="/plans" className="inline-block py-2 text-brand hover:text-ink font-bold underline underline-offset-4">
              مشاهده پلن‌ها و خرید
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] text-muted">سالن‌یار • دستیار هوشمند زیبایی</footer>
    </div>
  );
}
