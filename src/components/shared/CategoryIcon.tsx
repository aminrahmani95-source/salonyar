import { BEAUTY_META, type BeautyKind } from "@/lib/beauty";
import { Icon3D } from "./Icon3D";

/** آیکون دسته‌ی خدمت روی زمینه‌ی رنگی ملایم همان دسته */
export function CategoryIcon({ kind, size = 44, rounded = "rounded-2xl" }: { kind: BeautyKind; size?: number; rounded?: string }) {
  const meta = BEAUTY_META[kind];
  return (
    <span
      className={`${meta.tone} tone-chip ${rounded} flex items-center justify-center shrink-0`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Icon3D name={meta.icon} size={Math.round(size * 0.6)} />
    </span>
  );
}
