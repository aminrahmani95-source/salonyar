"use client";

import { useId, useState } from "react";
import { Check, Save } from "lucide-react";
import { BRAND_ACCENTS } from "@/lib/extensions";
import { Salon } from "@/lib/types";
import { SalonLogo } from "@/components/shared/SalonLogo";
import { errorMessage, type Backend } from "@/lib/backend";
import { blobToDataUrl, compressImage } from "@/lib/image";

interface SalonBrandingSettingsProps {
  salon: Salon;
  backend: Backend;
  /** false when the platform owner is viewing the salon (it would change his own password) */
  canChangePassword: boolean;
  onUpdated: (updated: Salon) => void;
}

export function SalonBrandingSettings({ salon, backend, canChangePassword, onUpdated }: SalonBrandingSettingsProps) {
  const [name, setName] = useState(salon.name);
  const [tagline, setTagline] = useState(salon.tagline);
  const [address, setAddress] = useState(salon.address);
  const [phone, setPhone] = useState(salon.phone);
  const [instagram, setInstagram] = useState(salon.instagram || "");
  const [slotIntervalMinutes, setSlotIntervalMinutes] = useState(salon.slotIntervalMinutes);
  const [accentColor, setAccentColor] = useState(salon.branding.accentColor || "#8B324F");
  const [logoUrl, setLogoUrl] = useState(salon.branding.logoUrl || "");
  const [logoBlob, setLogoBlob] = useState<Blob | null>(null);
  const [newPin, setNewPin] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const nameId = useId();
  const taglineId = useId();
  const phoneId = useId();
  const igId = useId();
  const addrId = useId();
  const intervalId = useId();
  const pinId = useId();

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const small = await compressImage(file, 512);
      setLogoBlob(small);
      setLogoUrl(await blobToDataUrl(small)); // preview until saved
    } catch (err) {
      setFormError(errorMessage(err));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setFormError("");
    try {
      if (newPin && newPin.length < 6) throw new Error("رمز جدید باید حداقل ۶ کاراکتر باشد.");
      let finalLogo = logoUrl;
      if (logoBlob) finalLogo = await backend.uploadSalonImage(salon.id, logoBlob, "logo");
      const updated = await backend.updateSalonProfile(salon.id, {
        name,
        tagline,
        address,
        phone,
        instagram,
        slotIntervalMinutes,
        logoUrl: finalLogo,
        accentColor,
      });
      if (newPin) await backend.changeOwnPassword(newPin);
      setLogoBlob(null);
      setLogoUrl(updated.branding.logoUrl || "");
      onUpdated(updated);
      setNewPin("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-3xl p-6 border border-[#EDE2DF] shadow-[0_10px_35px_-15px_rgba(38,19,27,0.12)] space-y-6"
    >
      <div>
        <h3 className="text-base font-extrabold text-[#26131B]">برندینگ، لوگو و تنظیمات سالن</h3>
        <p className="text-xs text-[#6E5A62] mt-0.5">
          لوگو و رنگ اختصاصی سالن روی پنل مدیریت، صفحه رزرو و پوستر QR اعمال می‌شود.
        </p>
      </div>

      {/* Logo & Color Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-4 rounded-2xl bg-[#FCF8F7] border border-[#EDE2DF]">
        <div className="flex items-center gap-4">
          <SalonLogo name={name} logoUrl={logoUrl} accentColor={accentColor} size="lg" />
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#26131B]">لوگوی سالن</div>
            <div className="flex flex-wrap gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-white border border-[#EDE2DF] text-xs font-bold text-[#26131B] hover:bg-[#F8ECF0]/60 cursor-pointer transition">
                آپلود لوگو
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoUrl("");
                    setLogoBlob(null);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer transition"
                >
                  حذف لوگو
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-[#26131B]">رنگ اختصاصی برند</div>
          <div className="flex flex-wrap items-center gap-2.5">
            {BRAND_ACCENTS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setAccentColor(c.hex)}
                style={{ backgroundColor: c.hex }}
                title={c.label}
                aria-label={c.label}
                aria-pressed={accentColor === c.hex}
                className={`w-8 h-8 rounded-full transition cursor-pointer ${
                  accentColor === c.hex
                    ? "ring-2 ring-offset-2 ring-[#26131B] scale-110"
                    : "hover:scale-105"
                }`}
              />
            ))}
            <input
              type="color"
              aria-label="انتخاب رنگ دلخواه"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              title="انتخاب رنگ دلخواه"
              className="w-8 h-8 rounded-full border border-[#EDE2DF] cursor-pointer bg-white p-0.5"
            />
          </div>
        </div>
      </div>

      {/* Info Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={nameId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            نام سالن *
          </label>
          <input
            id={nameId}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        <div>
          <label htmlFor={taglineId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            شعار / توضیح کوتاه
          </label>
          <input
            id={taglineId}
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        <div>
          <label htmlFor={phoneId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            شماره تماس سالن
          </label>
          <input
            id={phoneId}
            type="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        <div>
          <label htmlFor={igId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            اینستاگرام (بدون @)
          </label>
          <input
            id={igId}
            type="text"
            dir="ltr"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={addrId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            آدرس سالن
          </label>
          <input
            id={addrId}
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        <div>
          <label htmlFor={intervalId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            فاصله بازه‌های نوبت
          </label>
          <select
            id={intervalId}
            value={slotIntervalMinutes}
            onChange={(e) => setSlotIntervalMinutes(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] text-sm bg-[#FCF8F7]/50 text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          >
            <option value={15}>هر ۱۵ دقیقه</option>
            <option value={30}>هر ۳۰ دقیقه</option>
            <option value={45}>هر ۴۵ دقیقه</option>
            <option value={60}>هر ۶۰ دقیقه</option>
          </select>
        </div>
        {canChangePassword && (
        <div>
          <label htmlFor={pinId} className="block text-xs font-bold text-[#26131B] mb-1.5">
            تغییر رمز ورود خودتان (اختیاری)
          </label>
          <input
            id={pinId}
            type="password"
            autoComplete="new-password"
            dir="ltr"
            minLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="رمز جدید، حداقل ۶ کاراکتر"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE2DF] bg-[#FCF8F7]/50 text-sm text-right text-[#26131B] focus:bg-white focus:outline-none focus:border-[#8B324F]"
          />
        </div>
        )}
      </div>

      {formError && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {formError}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        style={{ backgroundColor: accentColor }}
        className="flex items-center gap-2 px-6 py-3 rounded-2xl text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60 hover:opacity-95 shadow-sm"
      >
        {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
        <span>{saving ? "در حال ذخیره..." : saved ? "ذخیره شد" : "ذخیره برندینگ و تنظیمات"}</span>
      </button>
    </form>
  );
}
