// تم روشن/تیره
// پیش‌فرض: خودکار، مطابق تنظیم گوشی یا کامپیوتر.
// اگر کاربر با دکمه تم را عوض کند، انتخابش در همین مرورگر ذخیره می‌شود.
// اگر دوباره به همان حالتِ گوشی برگردد، ذخیره پاک می‌شود و برنامه دوباره خودکار می‌شود.

export const THEME_STORAGE_KEY = "salonyar-theme";
export type ThemeChoice = "light" | "dark";

const META_COLORS: Record<ThemeChoice, string> = {
  light: "#26131B",
  dark: "#1C0F15",
};

/** اسکریپت کوچکی که قبل از نمایش صفحه اجرا می‌شود تا صفحه چشمک سفید نزند. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k="${THEME_STORAGE_KEY}";var t=null;try{t=localStorage.getItem(k)}catch(e){}var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;

export function systemPrefersDark(): boolean {
  try {
    return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function readStoredTheme(): ThemeChoice | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

export function currentTheme(): ThemeChoice {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", META_COLORS[theme]);
}

/** انتخاب کاربر را اعمال و ذخیره می‌کند؛ اگر با تنظیم دستگاه یکی باشد، به حالت خودکار برمی‌گردد. */
export function chooseTheme(theme: ThemeChoice) {
  applyTheme(theme);
  try {
    const matchesSystem = (theme === "dark") === systemPrefersDark();
    if (matchesSystem) localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* حالت خصوصی مرورگر: فقط برای همین صفحه اعمال می‌شود */
  }
}
