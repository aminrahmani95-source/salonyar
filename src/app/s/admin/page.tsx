"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthGate } from "@/components/shared/AuthGate";
import { SalonNotebookAdmin } from "@/components/salon-admin/SalonNotebookAdmin";
import { readSlug } from "@/lib/paths";

function SalonAdminContent() {
  const params = useSearchParams();
  const slug = readSlug(`?${params.toString()}`);
  return (
    <AuthGate
      role="salon_admin"
      slug={slug}
      title="ورود به دفتر نوبت سالن"
      subtitle="شماره موبایل و رمز عبور مدیر سالن را وارد کنید"
    >
      {(session) => (
        <SalonNotebookAdmin key={slug} slug={slug} viewerIsSuperAdmin={session.role === "super_admin"} />
      )}
    </AuthGate>
  );
}

export default function SalonAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#FCF8F7] text-sm text-[#9A858E]">
          در حال بارگذاری...
        </div>
      }
    >
      <SalonAdminContent />
    </Suspense>
  );
}
