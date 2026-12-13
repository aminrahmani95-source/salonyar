"use client";

import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Check, Copy, Download, Printer, Share2 } from "lucide-react";
import { Salon } from "@/lib/types";
import { SalonLogo } from "@/components/shared/SalonLogo";

interface QrPosterCardProps {
  salon: Salon;
  bookingUrl: string;
}

export function QrPosterCard({ salon, bookingUrl }: QrPosterCardProps) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  function copyLink() {
    navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadQr() {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${salon.slug}.png`;
    a.click();
  }

  function shareWhatsApp() {
    const text = `سلام! برای رزرو آنلاین نوبت در ${salon.name} روی لینک زیر بزنید:\n${bookingUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Boutique Branded Poster */}
      <div className="bg-surface rounded-3xl p-8 border border-line text-center space-y-5 shadow-[0_14px_40px_-16px_rgba(38,19,27,0.14)]">
        <div className="flex flex-col items-center gap-2.5">
          <SalonLogo
            name={salon.name}
            logoUrl={salon.branding.logoUrl}
            accentColor={salon.branding.accentColor}
            size="lg"
          />
          <h3 className="text-xl font-black text-ink">{salon.name}</h3>
          <p className="text-xs text-muted">{salon.tagline}</p>
        </div>

        <div
          ref={qrRef}
          className="inline-block p-4 rounded-3xl border-2 bg-surface shadow-xs"
          style={{ borderColor: salon.branding.accentColor }}
        >
          <QRCodeCanvas
            value={bookingUrl}
            size={200}
            level="H"
            fgColor={salon.branding.accentColor || "#8B324F"}
            bgColor="#FFFFFF"
          />
        </div>

        <div className="space-y-1">
          <div className="text-sm font-extrabold text-ink">
            اسکن کنید و آنلاین نوبت بگیرید
          </div>
          <div className="text-xs text-muted">
            انتخاب خدمت، متخصص و ساعت دلخواه بدون تماس تلفنی
          </div>
        </div>

        {salon.address && (
          <div className="pt-3 border-t border-line text-[11px] text-muted">
            {salon.address} {salon.phone ? `• ${salon.phone}` : ""}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="bg-surface rounded-3xl p-6 border border-line shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-5 no-print">
        <div>
          <h3 className="text-base font-extrabold text-ink">
            لینک و پوستر QR کد اختصاصی سالن
          </h3>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            این کد اختصاصی آدرس <span dir="ltr" className="font-semibold text-ink">/s/{salon.slug}</span> است و با لوگو و رنگ برند
            خودتان ساخته شده است.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-canvas p-2 rounded-2xl border border-line">
          <input
            type="text"
            readOnly
            aria-label="لینک صفحه رزرو سالن"
            dir="ltr"
            value={bookingUrl}
            className="flex-1 bg-transparent text-xs text-ink px-2 focus:outline-none"
          />
          <button
            type="button"
            onClick={copyLink}
            style={{ backgroundColor: salon.branding.accentColor }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold transition cursor-pointer shrink-0 hover:opacity-95"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "کپی شد" : "کپی لینک"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={downloadQr}
            className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl border border-line hover:bg-canvas text-ink text-xs font-bold transition cursor-pointer"
          >
            <Download className="w-4 h-4 text-brand" />
            <span>دانلود PNG</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl border border-line hover:bg-canvas text-ink text-xs font-bold transition cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#C69C6D]" />
            <span>چاپ پوستر</span>
          </button>
          <button
            type="button"
            onClick={shareWhatsApp}
            className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>واتساپ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
