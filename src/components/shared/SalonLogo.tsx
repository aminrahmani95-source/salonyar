"use client";

interface SalonLogoProps {
  name: string;
  logoUrl?: string;
  accentColor?: string;
  size?: "sm" | "md" | "lg";
}

export function SalonLogo({
  name,
  logoUrl,
  accentColor = "#8B324F",
  size = "md",
}: SalonLogoProps) {
  const sizeClass =
    size === "sm"
      ? "w-9 h-9 text-sm rounded-xl"
      : size === "lg"
      ? "w-14 h-14 text-xl rounded-2xl"
      : "w-11 h-11 text-base rounded-xl";

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className={`${sizeClass} object-cover border border-line bg-surface shrink-0`}
      />
    );
  }

  const initial = salonInitial(name);
  return (
    <div
      style={{ backgroundColor: accentColor }}
      className={`${sizeClass} text-white font-bold flex items-center justify-center shrink-0 ring-1 ring-white/25`}
    >
      {initial}
    </div>
  );
}

/** کلمه‌های عمومی مثل «سالن» یا «استودیو» حرف اولِ لوگو را نمی‌سازند؛ «استودیو زیبایی رُز» → «ر» */
const GENERIC_WORDS = new Set(["سالن", "آرایشگاه", "آرایشی", "استودیو", "استدیو", "کلینیک", "خانه", "گالری", "مرکز", "زیبایی", "و"]);

export function salonInitial(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const word = words.find((w) => !GENERIC_WORDS.has(w)) ?? words[0] ?? "";
  return word.replace(/[\u064B-\u065F\u0670]/g, "").charAt(0) || "س";
}
