"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PublicBookingClient } from "@/components/salon-public/PublicBookingClient";
import { useState } from "react";
import { readSlug } from "@/lib/paths";
import { createDemoBackend } from "@/lib/backend/demo";

function SalonPublicContent() {
  const params = useSearchParams();
  const slug = readSlug(`?${params.toString()}`);
  const isDemo = params.get("demo") === "1";
  const [demoBackend] = useState(() => (isDemo ? createDemoBackend(false) : undefined));
  if (!slug) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#FCF8F7] px-6 text-center text-base text-[#26131B]">
        آدرس سالن کامل نیست. لینک یا QR کدی را که سالن به شما داده دوباره باز کنید.
      </div>
    );
  }
  return <PublicBookingClient key={slug} slug={slug} backend={demoBackend} />;
}

export default function SalonPublicPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#FCF8F7] text-sm text-[#9A858E]">
          در حال بارگذاری...
        </div>
      }
    >
      <SalonPublicContent />
    </Suspense>
  );
}
