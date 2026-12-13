"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { EXTENSION_CATALOG } from "@/lib/extensions";
import { formatPrice } from "@/lib/format";
import { ExtensionKey } from "@/lib/types";

interface LockedExtensionCardProps {
  extensionKey: ExtensionKey;
}

export function LockedExtensionCard({ extensionKey }: LockedExtensionCardProps) {
  const meta = EXTENSION_CATALOG.find((e) => e.key === extensionKey);

  return (
    <div className="bg-white rounded-3xl p-8 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] text-center max-w-lg mx-auto space-y-4">
      <div className="w-13 h-13 rounded-2xl bg-[#F8ECF0] border border-[#EDE2DF] text-[#8B324F] flex items-center justify-center mx-auto">
        <Lock className="w-5 h-5" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-base font-extrabold text-[#26131B]">
          اکستنشن «{meta?.title || extensionKey}» غیرفعال است
        </h3>
        <p className="text-xs text-[#6E5A62] leading-relaxed">
          {meta?.description}. برای استفاده از این قابلیت، باید از طریق سیستم مادر (پشتیبانی)
          این اکستنشن برای سالن شما فعال شود. برای ارتقا با پشتیبانی تماس بگیرید.
        </p>
      </div>
      {meta && (
        <div className="inline-block px-4 py-1.5 rounded-full bg-[#FCF8F7] border border-[#EDE2DF] text-xs font-bold text-[#26131B]">
          تعرفه افزونه: {formatPrice(meta.monthlyPrice)} / ماه
        </div>
      )}
      <div className="pt-2">
        <Link
          href="/plans/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#8B324F] to-[#5D1D33] hover:opacity-95 text-white text-xs font-bold transition shadow-xs"
        >
          مشاهده پلن‌ها و ارتقا
        </Link>
      </div>
    </div>
  );
}
