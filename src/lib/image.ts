/**
 * Photos from phones are often 3–8 MB. Before upload we shrink them in the
 * browser so they fit the 2 MB server limit and load fast on mobile data.
 */
export async function compressImage(file: Blob, maxSide = 1280, quality = 0.82): Promise<Blob> {
  if (typeof document === "undefined") return file;
  if (!file.type.startsWith("image/")) {
    throw new Error("فقط فایل عکس قابل انتخاب است.");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("این عکس باز نشد. لطفاً عکس دیگری (JPG یا PNG) انتخاب کنید."));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);
    const toBlob = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    const out = (await toBlob("image/webp")) || (await toBlob("image/jpeg"));
    if (!out) return file;
    if (out.size > 2 * 1024 * 1024) {
      throw new Error("حجم عکس خیلی زیاد است. لطفاً عکس کوچک‌تری انتخاب کنید.");
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("خواندن فایل ممکن نشد."));
    reader.readAsDataURL(blob);
  });
}
