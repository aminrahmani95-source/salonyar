import type { Icon3DName } from "@/components/shared/Icon3D";

// دسته‌بندی خدمات زیبایی → آیکون و رنگ ملایم
export type BeautyKind = "nail" | "hair" | "skin" | "brow" | "makeup" | "spa" | "other";

export const BEAUTY_META: Record<BeautyKind, { icon: Icon3DName; tone: string; label: string }> = {
  nail: { icon: "nail-polish", tone: "tone-nail", label: "ناخن" },
  hair: { icon: "woman-getting-haircut", tone: "tone-hair", label: "مو" },
  skin: { icon: "lotion-bottle", tone: "tone-skin", label: "پوست" },
  brow: { icon: "eye", tone: "tone-brow", label: "ابرو و مژه" },
  makeup: { icon: "lipstick", tone: "tone-makeup", label: "آرایش" },
  spa: { icon: "lotus", tone: "tone-spa", label: "ماساژ و اسپا" },
  other: { icon: "cherry-blossom", tone: "tone-other", label: "سایر" },
};

const RULES: [BeautyKind, string[]][] = [
  ["nail", ["ناخن", "مانیکور", "پدیکور", "لاک", "کاشت", "ژلیش", "nail"]],
  ["brow", ["ابرو", "مژه", "میکروبلیدینگ", "هاشور", "لیفت", "brow", "lash"]],
  ["makeup", ["میکاپ", "آرایش", "گریم", "عروس", "شینیون", "makeup"]],
  ["skin", ["پوست", "فیشیال", "پاکسازی", "اسکین", "لایه", "هیدرا", "جوان", "skin", "facial"]],
  ["spa", ["ماساژ", "اسپا", "اپیلاسیون", "واکس", "بدن", "spa", "massage"]],
  ["hair", ["مو", "رنگ", "کوتاهی", "بالیاژ", "براشینگ", "کراتین", "هایلایت", "آمبره", "اکستنشن", "hair"]],
];

/** نوع خدمت از روی دسته‌بندی (و اگر لازم بود نام خدمت) */
export function beautyKind(...texts: (string | undefined)[]): BeautyKind {
  for (const t of texts) {
    if (!t) continue;
    const s = t.toLowerCase();
    for (const [kind, words] of RULES) if (words.some((w) => s.includes(w))) return kind;
  }
  return "other";
}
