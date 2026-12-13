"use client";

import { useId, useState } from "react";
import { Eye, EyeOff, Lock, Phone } from "lucide-react";
import { BACKEND_MODE, errorMessage, getBackend } from "@/lib/backend";
import { LOCAL_DEMO_ACCOUNTS } from "@/lib/backend/localSeed";
import type { Session } from "@/lib/types";

interface LoginFormProps {
  submitLabel: string;
  onSuccess: (session: Session) => void;
}

/** Phone + password sign-in. Every person has their own account, created by the platform owner. */
export function LoginForm({ submitLabel, onSuccess }: LoginFormProps) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const phoneId = useId();
  const passwordId = useId();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session = await getBackend().signIn(phone, password);
      onSuccess(session);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full pr-10 py-3 rounded-xl border border-[#EDE2DF] text-base text-right text-[#26131B] bg-[#FCF8F7]/60 focus:bg-white focus:outline-none focus:border-[#8B324F] transition";

  return (
    <div className="space-y-5">
      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label htmlFor={phoneId} className="block text-sm font-bold text-[#26131B] mb-1.5">
            شماره موبایل
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-[#9A858D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={phoneId}
              name="username"
              type="tel"
              inputMode="tel"
              autoComplete="username"
              enterKeyHint="next"
              required
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912..."
              className={`${inputClass} pl-3.5`}
            />
          </div>
        </div>

        <div>
          <label htmlFor={passwordId} className="block text-sm font-bold text-[#26131B] mb-1.5">
            رمز عبور
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#9A858D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className={`${inputClass} pl-10`}
            />
            <button
              type="button"
              aria-label={showPassword ? "مخفی کردن رمز" : "نمایش رمز"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9A858D] hover:text-[#26131B] cursor-pointer transition p-1"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 text-white text-base font-bold transition cursor-pointer disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(139,50,79,0.55)]"
        >
          {loading ? "در حال ورود..." : submitLabel}
        </button>
        <p className="text-xs text-[#9A858E] text-center leading-relaxed">
          رمز را فراموش کرده‌اید؟ با پشتیبانی سالن‌یار تماس بگیرید تا رمز جدید برایتان تعیین شود.
        </p>
      </form>

      {BACKEND_MODE === "local" && (
        <div className="rounded-xl py-3 px-3.5 border border-dashed border-[#C69C6D] bg-[#FCF8F7] text-xs text-[#6E5A62] space-y-1.5">
          <div className="font-bold text-[#26131B]">حالت آزمایشی (بدون سرور) — حساب‌های نمونه:</div>
          {LOCAL_DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.phone}
              type="button"
              onClick={() => {
                setPhone(a.phone);
                setPassword(a.password);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-white cursor-pointer"
            >
              <span>{a.role}</span>
              <span dir="ltr" className="font-mono text-[#26131B]">
                {a.phone} / {a.password}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
