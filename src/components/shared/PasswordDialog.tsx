"use client";

import { useEffect, useId, useRef, useState } from "react";
import { KeyRound, RefreshCw } from "lucide-react";

interface PasswordDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: (password: string) => Promise<void> | void;
  onCancel: () => void;
}

/** Easy-to-dictate random password (no look-alike characters). */
export function suggestPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  const rnd = new Uint32Array(8);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(rnd);
  else for (let i = 0; i < rnd.length; i++) rnd[i] = Math.floor(Math.random() * 1e9);
  for (let i = 0; i < 8; i++) out += chars[rnd[i] % chars.length];
  return out;
}

/**
 * Asks the platform owner for a password for someone else's account (new salon
 * owner, password reset). The password is shown in clear text on purpose: it
 * has to be read out or sent to the salon owner.
 */
export function PasswordDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: PasswordDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputId = useId();
  const titleId = useId();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPassword(suggestPassword());
      setError("");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.trim().length < 6) {
      setError("رمز باید حداقل ۶ کاراکتر باشد.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onConfirm(password.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا رخ داد.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onCancel}
      className="m-auto w-[min(92vw,26rem)] rounded-3xl p-0 border border-[#EDE2DF] shadow-2xl bg-white text-[#26131B]"
    >
      <form onSubmit={submit} className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#8B324F]" />
          <h2 id={titleId} className="text-base font-extrabold">
            {title}
          </h2>
        </div>
        <p className="text-sm text-[#6E5A62] leading-relaxed">{description}</p>
        <div>
          <label htmlFor={inputId} className="block text-sm font-bold mb-1.5">
            رمز ورود (حداقل ۶ کاراکتر)
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              type="text"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="flex-1 px-3.5 py-3 rounded-xl border border-[#EDE2DF] text-base font-mono text-left"
            />
            <button
              type="button"
              onClick={() => setPassword(suggestPassword())}
              className="px-3 rounded-xl border border-[#EDE2DF] text-[#6E5A62] hover:text-[#26131B] cursor-pointer"
              title="ساخت رمز تصادفی"
              aria-label="ساخت رمز تصادفی"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#9A858E] mt-1.5">این رمز را یادداشت کنید و به مدیر سالن بدهید.</p>
        </div>
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}
        <div className="flex gap-2 justify-end pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-[#EDE2DF] text-sm font-bold cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? "در حال ثبت..." : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
