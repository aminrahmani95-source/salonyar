"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BASE_PATH } from "@/lib/backend/config";
import { Icon3D } from "@/components/shared/Icon3D";

/**
 * GitHub Pages shows this page for any address that is not a real file.
 * Short salon links from QR codes (…/s/<salon>) land here and are forwarded
 * to the real page (…/s/?n=<salon>).
 */
export default function NotFound() {
  const [redirecting, setRedirecting] = useState(true);

  useEffect(() => {
    const path = window.location.pathname.slice(BASE_PATH.length);
    const m = /^\/s\/([a-z0-9-]+)(\/admin)?\/?$/i.exec(path);
    if (m && m[1].toLowerCase() !== "admin") {
      const slug = m[1].toLowerCase();
      window.location.replace(`${BASE_PATH}/s/${m[2] ? "admin/" : ""}?n=${slug}`);
      return;
    }
    // oxlint-disable-next-line react/set-state-in-effect
    setRedirecting(false);
  }, []);

  if (redirecting) {
    return <div className="min-h-dvh bg-canvas" />;
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <Icon3D name="magnifying-glass-tilted-left" size={64} />
      <h1 className="text-xl font-bold text-ink">صفحه پیدا نشد</h1>
      <p className="text-sm text-muted">آدرس واردشده درست نیست یا این صفحه دیگر وجود ندارد.</p>
      <Link href="/" className="px-5 py-3 rounded-2xl bg-brand-fill text-white text-sm font-bold">
        رفتن به صفحه اصلی
      </Link>
    </main>
  );
}
