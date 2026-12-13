"use client";

import { useEffect, useState } from "react";
import { DatabaseZap } from "lucide-react";
import type { Backend } from "@/lib/backend";
import { EXPECTED_SCHEMA_VERSION, pendingMigrations } from "@/lib/backend/schemaVersion";
import { toPersianDigits } from "@/lib/format";

/**
 * Tells the platform owner, in plain words, which SQL file(s) still have to be
 * run in Supabase → SQL Editor for this version of the app to work.
 */
export function SchemaBanner({ backend }: { backend: Backend }) {
  const [state, setState] = useState<{ version: number | null } | "ok" | "unknown">("unknown");

  useEffect(() => {
    if (backend.mode !== "supabase") return;
    let cancelled = false;
    backend
      .getSchemaVersion()
      .then((version) => {
        if (cancelled) return;
        setState(version !== null && version >= EXPECTED_SCHEMA_VERSION ? "ok" : { version });
      })
      .catch(() => {
        /* offline: say nothing rather than something wrong */
      });
    return () => {
      cancelled = true;
    };
  }, [backend]);

  if (state === "ok" || state === "unknown") return null;
  const files = pendingMigrations(state.version);

  return (
    <div role="alert" className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 text-rose-900 space-y-2">
      <div className="flex items-center gap-2 font-extrabold">
        <DatabaseZap className="w-5 h-5" />
        <span>سرور به‌روز نیست — این فایل‌ها را در Supabase اجرا کنید</span>
      </div>
      <p className="text-sm leading-relaxed">
        {state.version === null
          ? "سرور هنوز راه‌اندازی نشده یا آخرین فایل اجرا نشده است."
          : `نسخه‌ی فعلی سرور ${toPersianDigits(state.version)} است و این نسخه‌ی برنامه به ${toPersianDigits(EXPECTED_SCHEMA_VERSION)} نیاز دارد.`}{" "}
        در Supabase بخش SQL Editor، این فایل‌ها را از پوشه‌ی <span dir="ltr">supabase/migrations</span> به ترتیب
        اجرا کنید (اجرای دوباره‌ی هر فایل بی‌خطر است):
      </p>
      <ol className="list-decimal pr-5 text-sm space-y-0.5">
        {files.map((f) => (
          <li key={f.file}>
            <span dir="ltr" className="font-mono">{f.file}</span> — {f.title}
          </li>
        ))}
      </ol>
    </div>
  );
}
