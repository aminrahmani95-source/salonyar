"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Sparkles } from "lucide-react";
import { errorMessage, getBackend } from "@/lib/backend";
import { salonAdminHref } from "@/lib/paths";
import type { Session, UserRole } from "@/lib/types";
import { LoginForm } from "./LoginForm";

interface AuthGateProps {
  /** Who may open this page. The platform owner may open every salon panel too. */
  role: UserRole;
  /** For salon pages: the salon this page belongs to. */
  slug?: string;
  title: string;
  subtitle: string;
  children: (session: Session) => React.ReactNode;
}

type GateState =
  | { kind: "checking" }
  | { kind: "signed-out" }
  | { kind: "error"; message: string }
  | { kind: "wrong-account"; session: Session }
  | { kind: "ok"; session: Session };

function allowed(session: Session, role: UserRole, slug?: string): boolean {
  if (session.role === "super_admin") return true;
  return role === "salon_admin" && !!slug && session.salonSlug === slug;
}

/**
 * Shows the page only to the right signed-in account. This is for comfort only:
 * the server refuses data to anyone else anyway (RLS).
 */
export function AuthGate({ role, slug, title, subtitle, children }: AuthGateProps) {
  const [state, setState] = useState<GateState>({ kind: "checking" });

  const check = useCallback(async () => {
    try {
      const session = await getBackend().getSession();
      if (!session) setState({ kind: "signed-out" });
      else setState(allowed(session, role, slug) ? { kind: "ok", session } : { kind: "wrong-account", session });
    } catch (err) {
      setState({ kind: "error", message: errorMessage(err) });
    }
  }, [role, slug]);

  useEffect(() => {
    // checking the stored sign-in is an external system (browser storage / server)
    // oxlint-disable-next-line react/set-state-in-effect
    void check();
  }, [check]);

  if (state.kind === "checking") {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#FCF8F7]">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#6E5A62]">
          <Sparkles className="w-4 h-4 text-[#C69C6D] animate-pulse" />
          <span>در حال بررسی دسترسی...</span>
        </div>
      </div>
    );
  }

  if (state.kind === "ok") return <>{children(state.session)}</>;

  return (
    <div className="min-h-dvh bg-[#FCF8F7] silk-ambient flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-white rounded-3xl p-7 border border-[#EDE2DF] shadow-[0_20px_50px_-20px_rgba(38,19,27,0.16)] space-y-6">
        <div className="space-y-2.5 text-center">
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#2D111C] to-[#8B324F] text-[#F3E6D8] flex items-center justify-center mx-auto shadow-[0_10px_25px_-8px_rgba(139,50,79,0.5)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black text-[#26131B]">{title}</h1>
          <p className="text-sm text-[#6E5A62] leading-relaxed">{subtitle}</p>
        </div>

        {state.kind === "error" && (
          <div className="space-y-3 text-center">
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {state.message}
            </div>
            <button
              type="button"
              onClick={() => {
                setState({ kind: "checking" });
                void check();
              }}
              className="px-5 py-3 rounded-2xl bg-[#8B324F] text-white text-sm font-bold cursor-pointer"
            >
              تلاش دوباره
            </button>
          </div>
        )}

        {state.kind === "wrong-account" && (
          <div className="space-y-3 text-center text-sm text-[#4D363F]">
            <p>
              با حساب <span dir="ltr">{state.session.phone}</span> وارد شده‌اید که به این بخش دسترسی ندارد.
            </p>
            {state.session.salonSlug && (
              <Link
                href={salonAdminHref(state.session.salonSlug)}
                className="block py-3 rounded-2xl bg-[#8B324F] text-white font-bold"
              >
                رفتن به دفتر نوبت سالن خودم
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                await getBackend().signOut();
                setState({ kind: "signed-out" });
              }}
              className="w-full py-3 rounded-2xl border border-[#EDE2DF] font-bold cursor-pointer"
            >
              خروج و ورود با حساب دیگر
            </button>
          </div>
        )}

        {state.kind === "signed-out" && (
          <LoginForm
            submitLabel="ورود"
            onSuccess={(session) =>
              setState(allowed(session, role, slug) ? { kind: "ok", session } : { kind: "wrong-account", session })
            }
          />
        )}
      </div>
    </div>
  );
}
