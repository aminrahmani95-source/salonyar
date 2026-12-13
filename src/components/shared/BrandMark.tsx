/** نشانه‌ی سالن‌یار: یک مربع ساده با حرف «س» (بدون گرادیان و آیکون تزئینی) */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="rounded-lg bg-ink text-canvas font-bold flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      س
    </span>
  );
}
