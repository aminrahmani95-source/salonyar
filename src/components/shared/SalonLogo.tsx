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
        className={`${sizeClass} object-cover border border-[#EDE2DF] bg-white shrink-0 shadow-[0_6px_18px_-8px_rgba(38,19,27,0.18)]`}
      />
    );
  }

  const initial = name.trim().charAt(0) || "س";
  return (
    <div
      style={{ backgroundColor: accentColor }}
      className={`${sizeClass} text-white font-extrabold flex items-center justify-center shrink-0 shadow-[0_8px_20px_-8px_rgba(38,19,27,0.3)] ring-1 ring-white/25`}
    >
      {initial}
    </div>
  );
}
