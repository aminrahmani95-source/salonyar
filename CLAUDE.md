# CLAUDE.md — راهنمای پروژه‌ی «سالن‌یار» برای هر چت/جلسه‌ی جدید

> این فایل را اول بخوان. وضعیت فعلی + قوانین کار اینجاست.
> هر وقت کار مهمی انجام دادی، بخش «تاریخچه» و «کارهای باز» همین فایل را به‌روز کن.
> آخرین به‌روزرسانی: ۲۲ آذر ۱۴۰۵ (۱۳ دسامبر ۲۰۲۶)

---

## ۱. صاحب پروژه و نحوه‌ی کار با او (مهم‌ترین بخش)

- **سپهر سیمیاری** — معمار/طراح؛ **کد نمی‌نویسد و نمی‌خواند**. همه‌ی کار فنی با Claude است.
- **زبان پاسخ: فارسی با خط فارسی** (او معمولاً فینگلیش تایپ می‌کند).
- پیش‌فرض: **خودت تصمیم بگیر، انجام بده، بعد کوتاه و با بولت گزارش بده.**
- فقط وقتی سؤال کن که واقعاً به او بستگی دارد (حساب کاربری، پول، تصمیم غیرقابل‌برگشت) یا منظورش را نفهمیدی. سؤال‌ها کم و چندگزینه‌ای.
- **قبل از هر تغییر بزرگ ظاهری یا ساختاری، ۲–۳ ماکت ساده نشان بده** و تا انتخاب نکرده چیزی نساز. سلیقه‌اش: ساده و خلوت، نه دکمه‌ی زیاد.
- **از صفر بازنویسی نکن**؛ همین را بهتر کن.
- **مثل کاربر واقعی تست کن** (کلیک واقعی، پر کردن فرم، گوشی و دسکتاپ، همه‌ی نقش‌ها) و **اسکرین‌شات بفرست**. «کد را خواندم» کافی نیست.
- آخر هر کار بگو: چه شد · چه چیزی را نتوانستی (صادقانه) · او دقیقاً چه کند (قدم‌به‌قدم).

## ۲. قوانین ایمنی (همیشه)

- `.env`، رمز، کلید سرویس (service_role) یا رشته‌ی اتصال دیتابیس **هرگز** داخل فایل یا گیت‌هاب نرود. کلید **anon/publishable** عمومی است و در `src/lib/backend/config.ts` می‌ماند (همه‌ی دسترسی‌ها روی سرور کنترل می‌شود).
- `.gitignore` این‌ها را بیرون نگه می‌دارد: `.env*`، `node_modules`، `out`، `dist`، `*-backup-*`، `*.zip`، `*.bak`، `/data/`.
- **هرگز `git push --force`.** انتشار فقط با `DEPLOY.bat` توسط خود سپهر.
- **رمز را برای او تایپ نکن**؛ ورودها را خودش انجام می‌دهد.
- به **داده‌ی واقعی/دیتابیس واقعی** دست نزن (فقط خواندن مجاز است). هر تغییر دیتابیس = یک فایل SQL شماره‌دار که خودش در SQL Editor اجرا می‌کند.
- روی **کپی کاری** کار کن و فقط فایل‌های تغییرکرده را برگردان. قبل از بازنویسی فایلی در پوشه‌ی او، مطمئن شو از نسخه‌ای که شروع کردی تغییر نکرده (ابزار commit با `expectedMtimeMs`).
- **پایان خط فایل‌ها را حفظ کن.** بیشتر فایل‌ها LF هستند؛ `SalonNotebookAdmin.tsx` و `SuperAdminConsole.tsx` و فایل‌های `.bat` **CRLF** هستند. `.gitattributes` با `* -text` جلوی تبدیل خودکار را می‌گیرد.
- پوشه‌ی اپ طلایی (`C:\Users\P30\Desktop\1`) فقط مرجع است؛ **هیچ‌وقت در آن تغییر نده.**

## ۳. پروژه چیست

**سالن‌یار** — پلتفرم چندسالنی نوبت‌دهی آرایشگاه‌ها. سپهر صاحب پلتفرم است؛ سالن‌ها اشتراک می‌خرند (کارت‌به‌کارت، تایید دستی).

- مسیر روی کامپیوتر سپهر: `C:\Users\P30\Desktop\arayeshgah`
- گیت‌هاب: `https://github.com/aminrahmani95-source/salonyar` (شاخه‌ی `main`)؛ سایت روی **GitHub Pages** از شاخه‌ی `gh-pages`:
  `https://aminrahmani95-source.github.io/salonyar/`
- سرور: **Supabase** — سازمان جدای `salonyar` (پلن رایگان؛ جدا از سازمان `talaie` تا سهمیه‌ی رایگان طلایی مصرف نشود)، پروژه `https://wmwglrkbyclcrcxfyxmg.supabase.co` · SQL Editor: `https://supabase.com/dashboard/project/wmwglrkbyclcrcxfyxmg/sql/new`. آدرس و کلید publishable در `src/lib/backend/config.ts`.

### نقش‌ها
| نقش | چه کسی | کجا |
|---|---|---|
| `super_admin` (مدیر کل) | سپهر | `/super-admin/` — سالن‌ها، سفارش‌ها، پلن/اکستنشن/سهمیه، کاربران، نرخ دلار و کارت، پشتیبان، گزارش خطا |
| `salon_admin` (مدیر سالن) | صاحب هر سالن | `/s/admin/?n=<slug>` — دفتر نوبت، خدمات، متخصصین، مشتریان، یادآوری ترمیم، گالری، QR، تنظیمات |
| مشتری (بدون ورود) | مشتریان سالن | `/s/?n=<slug>` (لینک کوتاه QR: `/s/<slug>`) — رزرو، پیگیری و لغو با «کد رهگیری + موبایل» |
- متخصصین سالن حساب ورود ندارند.
- **فقط مدیر کل کاربر می‌سازد** (ساخت سالن یا تایید سفارش + تعیین رمز اولیه). ثبت‌نام آزاد نداریم؛ در Supabase هم Sign-up باید خاموش باشد.
- ورود: موبایل + رمز (حداقل ۶ کاراکتر). ایمیل داخلی Supabase = `<موبایل>@salonyar.ir`.

### اکستنشن‌ها (هر سالن جدا)
`online_booking`، `quota_boost`، `customer_directory`، `smart_retention`، `reminders`، `portfolio` — قیمت‌ها در `src/lib/extensions.ts`.
**مهم:** قیمت سفارش را سرور حساب می‌کند (`calc_order_price_usd` در مایگریشن ۰۰۳) و باید با `calculateOrderPriceUsd` در `extensions.ts` یکی بماند (تست در هر دو طرف هست).

## ۴. تکنولوژی و دستورها

- Next.js 16 (App Router، **خروجی استاتیک** `output: "export"`، `basePath: /salonyar` در build)، React 19، TypeScript، Tailwind 4، lucide-react
- Supabase JS (Auth، RLS، RPC، Storage، Realtime)، **vitest**، **oxlint**، فونت وزیرمتن محلی (`@fontsource-variable/vazirmatn`؛ Google Fonts در ایران قابل اعتماد نیست)
- دستورها:
  - `npm run dev` — اجرای محلی (بدون `NEXT_PUBLIC_SUPABASE_URL` = حالت محلی با داده‌ی نمونه)
  - `npm run typecheck` · `npm run lint` · `npm test` · `npm run check` (هر سه)
  - `npm run build` → پوشه‌ی `out` · `npm run deploy` → gh-pages
  - `npm run sql:bundle` → ساخت `supabase/complete_setup.sql` از همه‌ی مایگریشن‌ها
- **وضعیت:** ۳۵ تست vitest موفق (شامل مقایسه‌ی تقویم شمسی با تقویم مرورگر برای هر روز ۲۰۰۰ تا ۲۰۶۰)، lint بدون error (فقط ۴ هشدار setState-in-effect)، build موفق، تست SQL (~۸۵ بررسی) موفق.

## ۵. معماری

```
src/
  app/                     صفحه‌ها (همه client، استاتیک)
    page.tsx               صفحه‌ی معرفی       plans/ checkout/ login/ demo/
    s/page.tsx             رزرو مشتری (?n=slug ؛ &demo=1 = داده‌ی نمونه در حافظه)
    s/admin/page.tsx       پنل سالن (AuthGate)
    super-admin/page.tsx   سیستم مادر (AuthGate)
    not-found.tsx          = 404.html → لینک کوتاه /s/<slug> را به /s/?n=<slug> می‌فرستد
    error.tsx              تور ایمنی خطای صفحه
  components/
    salon-admin/SalonNotebookAdmin.tsx (CRLF)  · SalonBrandingSettings · QrPosterCard · LockedExtensionCard
    salon-public/PublicBookingClient.tsx
    super-admin/SuperAdminConsole.tsx (CRLF) · SchemaBanner
    shared/ AuthGate · LoginForm · PasswordDialog · ConfirmDialog · ToastRegion(success/info/error) · ErrorBoundary · ClientBootstrap
  lib/
    backend/
      types.ts       ← رابط Backend (همه‌ی عملیات‌ها)
      supabase.ts    ← سرور واقعی
      local.ts       ← حالت محلی/دمو (localStorage)؛ همان قوانین سرور را تقلید می‌کند
      localSeed.ts   ← داده‌ی نمونه + حساب‌های آزمایشی
      demo.ts        ← بک‌اند دمو در حافظه
      outbox.ts      ← صف ارسال آفلاین
      errors.ts      ← تبدیل خطا به پیام فارسی
      config.ts      ← آدرس/کلید Supabase، basePath، نسخه
      schemaVersion.ts ← EXPECTED_SCHEMA_VERSION و فهرست فایل‌های SQL
    scheduling.ts (ساعت‌های آزاد، تداخل، یادآوری ترمیم) · format.ts · extensions.ts · paths.ts · image.ts · errorReporter.ts · useLiveReload.ts
public/  manifest.webmanifest · sw.js · icon-*.png  (PWA)
supabase/ migrations/001..005 · complete_setup.sql · tests/security_and_booking_test.sql
```

### جریان داده
- هر صفحه از `getBackend()` استفاده می‌کند؛ هیچ `fetch` مستقیم به API نیست (سرور Node نداریم).
- **قانون طلایی:** هر قانون دسترسی در کلاینت باید عیناً در سرور (RLS، تریگر، تابع SQL) هم باشد؛ کلاینت قابل اعتماد نیست. `local.ts` هم باید همان رفتار را داشته باشد.
- رزرو فقط از طریق تابع `book_appointment` (هم مشتری هم دفتر سالن): ساعت کاری، تداخل (به‌علاوه‌ی قید `appointments_no_staff_overlap` در خود جدول)، سقف ماهانه، اکستنشن رزرو آنلاین، حداکثر ۳ نوبت فعال آنلاین برای هر موبایل.
- صفحه‌ی عمومی فقط «ساعت‌های پر» را می‌گیرد (`get_public_salon`)، بدون نام/موبایل مشتری‌های دیگر.
- همگام‌سازی زنده: `useLiveReload` (Realtime روی appointments/orders/salons/services/staff + برگشت به برنامه بعد از ۲۰ ثانیه + آنلاین شدن).
- صف آفلاین (`outbox.ts`): تغییر وضعیت نوبت، یادداشت مشتری و ثبت نوبت دفتر وقتی اینترنت قطع است ذخیره و بعداً خودکار ارسال می‌شود؛ اگر سرور رد کند toast قرمز.
- عکس‌ها: در مرورگر کوچک می‌شوند (`image.ts`) و در سطل `salon-media/<salonId>/` آپلود می‌شوند (حداکثر ۲ مگ).
- گزارش خطا: `errorReporter.ts` → تابع `report_client_error` → جدول `client_error_reports` → «تنظیمات مالی ← گزارش خطاهای برنامه» در سیستم مادر.
- پشتیبان: دکمه‌ی «پشتیبان» (مدیر کل: همه؛ مدیر سالن: سالن خودش) → تابع `export_backup` → فایل JSON.

### ظاهر و تم (۲۲ آذر ۱۴۰۵)
- رنگ‌ها توکن هستند (در `src/app/globals.css`): `ink`, `ink-2`, `muted`, `faint`, `line`, `canvas`, `surface`, `mist`, `blush`, `blush-strong`, `cream`, `brand` (متن/خط)، `brand-fill` (پس‌زمینه‌ی دکمه با متن سفید)، `gold-ink`. **رنگ hex جدید ننویس**؛ از این‌ها استفاده کن (مثلاً `text-ink`, `bg-surface`, `border-line`).
- تم تیره «آلبالویی شب» (انتخاب سپهر): کلاس `dark` روی `<html>`. پیش‌فرض خودکار مثل گوشی؛ دکمه‌ی ماه/خورشید (`ThemeToggle`) در سربرگ همه‌ی صفحه‌ها. اگر انتخاب کاربر با گوشی یکی شود، ذخیره پاک می‌شود و دوباره خودکار می‌شود (`src/lib/theme.ts`). اسکریپت کوچک در `layout.tsx` قبل از نمایش صفحه تم را می‌گذارد.
- رنگ‌های وضعیت (rose/emerald/amber 50–200 و متن 600–900) در تم تیره با قوانین `.dark .bg-rose-50 …` در globals.css عوض می‌شوند. رنگ‌های ثابت روی سربرگ‌های بنفش تیره (`#2D111C`, `#F3E6D8`, گرادیان‌ها) عمداً توکن نشده‌اند.
- آیکون‌هایی که رنگ برند سالن دارند: کلاس `salon-accent-icon` + `style={{"--salon-accent": accent}}` (در تیره روشن‌تر می‌شود تا رنگ مشکی گم نشود).
- اندازه‌ی متن: روی گوشی (زیر ۶۴۰px) `text-[10px]`→12، `text-[11px]`→12.5، `text-xs`→13.5، `text-sm`→15 و فیلدهای فرم ۱۶px (تا آیفون زوم نکند). در globals.css.
- تاریخ: `src/lib/jalali.ts` (تبدیل شمسی↔میلادی، همان الگوریتم SQL) و `JalaliDatePicker` (مقدار همچنان میلادی YYYY-MM-DD ذخیره می‌شود). سهمیه‌ی ماهانه = ماه شمسی (`jalaliMonthKey`).
- فهرست نوبت‌ها: امروز و آینده اول (نزدیک‌ترین بالا)، بعد «نوبت‌های گذشته» (تازه‌ترین بالا).

## ۶. فایل‌های SQL و ترتیب اجرا

همه در `supabase/migrations`، **به ترتیب**، در Supabase → SQL Editor. هر فایل قابل اجرای چندباره است و داده‌ای پاک نمی‌کند.

| فایل | کار |
|---|---|
| `001_core_tables.sql` | جدول‌ها |
| `002_security_rls.sql` | RLS، توابع نقش، تریگرهای نگهبان |
| `003_public_booking_functions.sql` | رزرو، پیگیری، لغو، سفارش، قیمت |
| `004_admin_functions.sql` | ساخت کاربر/سالن، تایید سفارش، رمز، فعال/غیرفعال، حذف، نمای کلی، پشتیبان، `bootstrap_super_admin` |
| `005_storage_realtime_errors.sql` | سطل عکس، Realtime، گزارش خطا، `salonyar_schema_version()` |
| `006_password_digits.sql` | اعداد فارسی رمز به انگلیسی (مثل برنامه)، `owner_reset_password` (فقط SQL Editor)، نسخه = ۶ |
| `007_jalali_month_quota.sql` | `jalali_month_start(date)`؛ سقف ماهانه در `book_appointment` و «نوبت‌های این ماه» در `admin_platform_overview` با ماه شمسی، نسخه = ۷ |

- پروژه‌ی تازه: می‌شود فقط `supabase/complete_setup.sql` را یک‌جا اجرا کرد.
- بعد از آن یک بار: `select public.bootstrap_super_admin('09…', 'رمز', 'نام');` (فقط وقتی هیچ مدیر کلی نیست کار می‌کند؛ سپهر خودش تایپ می‌کند).
- رمز فراموش‌شده/خراب (هر حسابی، از SQL Editor): `select public.owner_reset_password('09…', 'رمز-جدید');`
- **درس:** هر جا رمز ساخته یا مقایسه می‌شود، اعداد فارسی باید در هر دو طرف یکسان تبدیل شوند (کلاینت `toEnglishDigits`، سرور `normalize_digits`). باگ ۲۲ آذر: رمز مدیر کل در SQL با اعداد فارسی ساخته شد و ورود «رمز اشتباه» می‌داد.
- **مهم:** هر مایگریشن تابع نسخه را روی شماره‌ی خودش می‌گذارد؛ اگر یک فایل قدیمی را تنها دوباره اجرا کردی، فایل‌های بعدی را هم به ترتیب دوباره اجرا کن.
- **مایگریشن جدید:** شماره‌ی بعدی (`008_…`)، idempotent، `salonyar_schema_version()` را بالا ببر، `EXPECTED_SCHEMA_VERSION` و `MIGRATION_FILES` در `schemaVersion.ts` را به‌روز کن، `npm run sql:bundle`، و با Postgres محلی + stub تست کن (پایین).
- اگر سرور عقب باشد، بالای سیستم مادر بنر قرمز نشان می‌دهد کدام فایل‌ها مانده‌اند.

## ۷. انتشار

- `FIRST_SETUP.bat` — فقط یک بار: git init، اتصال به `github.com/<user>/salonyar`، اولین آپلود.
- `DEPLOY.bat` — هر بار: ذخیره‌ی تغییرات (بدون .env و پشتیبان‌ها) ← `git pull --rebase` ← `npm ci` ← typecheck ← تست ← `git push` ← `npm run deploy`. هرگز force-push نمی‌کند و به دیتابیس دست نمی‌زند.
- بعد از هر انتشار، Claude باید خودش لینک زنده را باز کند و ببیند نسخه‌ی جدید بالا آمده (نسخه در `NEXT_PUBLIC_APP_VERSION`).
- اسم مخزن باید دقیقاً `salonyar` باشد (در `next.config.ts` → `REPO_NAME`).

## ۸. تست

- واحد: `npm test` (بدون اتصال به سرور واقعی).
- SQL: Postgres 16 محلی + stub شِمای Supabase (`auth.uid()` از `request.jwt.claim.sub`، نقش‌های anon/authenticated، storage، publication). فایل تست: `supabase/tests/security_and_booking_test.sql` — **فقط روی دیتابیس آزمایشی**.
- مرورگری: build بدون آدرس Supabase = حالت محلی. پوشه‌ی `out` را زیر `/salonyar/` سرو کن (۴۰۴ → `404.html` مثل GitHub Pages) و با Playwright روی گوشی (390×844) و دسکتاپ (1366×900) همه‌ی نقش‌ها را کلیک کن.
  - حساب‌های نمونه (فقط حالت محلی): مدیر کل `09120000000/123456` · رُز `09121111111/111111` · نیلوفر `09122222222/222222`.

## ۹. تاریخچه

- **۲۲ آذر ۱۴۰۵:** شروع کار با Claude. اپ Gemini داده را در فایل `data/platform.json` روی سرور Next نگه می‌داشت و API‌ها هیچ کنترل دسترسی نداشتند.
  - پایه: git، gitignore، oxlint، vitest، فونت محلی، build سالم.
  - سرور Supabase: ۵ مایگریشن با RLS، تریگر، توابع امن، Storage، Realtime، گزارش خطا، نسخه‌ی schema؛ تست امنیتی SQL (یک باگ NULL در `can_manage_salon` پیدا و رفع شد).
  - کلاینت: لایه‌ی Backend (Supabase + محلی)، ورود با رمز به‌جای پین، پیگیری با کد+موبایل، صف آفلاین، مرزهای خطا، پیام‌های فارسی، پشتیبان، بنر نسخه‌ی سرور، مدیریت حساب مدیر سالن (رمز، فعال/غیرفعال)، توقف سالن.
  - انتشار: خروجی استاتیک، 404 هدایت‌گر، PWA، `DEPLOY.bat`، `FIRST_SETUP.bat`.
  - رفع: قیمت سفارش پلن‌های آماده اشتباه ذخیره می‌شد (۲۹$ به‌جای ۱۵$)؛ متن خطاها در toast بریده می‌شد؛ پیوند «ارتقا» مدیر سالن را به سیستم مادر می‌برد.
  - مرحله‌ی ۵ (کیفیت): توکن‌های رنگ + تم تیره «آلبالویی شب» (خودکار + دکمه)، تقویم شمسی در «ثبت نوبت در دفتر»، متن بزرگ‌تر روی گوشی، ترتیب نوبت‌ها، سهمیه با ماه شمسی (مایگریشن ۰۰۷)، برچسب‌های دسترس‌پذیری فرم‌ها، سربرگ‌های جمع‌وجورتر روی گوشی.

## ۱۰. کارهای باز

1. **انجام شد (۲۲ آذر ۱۴۰۵):** سازمان و پروژه‌ی Supabase ساخته شد، `complete_setup.sql` اجرا شد (نسخه‌ی ۵)، ثبت‌نام آزاد خاموش شد، مخزن گیت‌هاب ساخته و کد آپلود شد، سایت با `DEPLOY.bat` روی `https://aminrahmani95-source.github.io/salonyar/` منتشر شد. روی سرور زنده بررسی شد: مهمان به جدول‌ها و توابع مدیر دسترسی ندارد و ثبت‌نام بسته است. **باقی‌مانده با سپهر:** اجرای `bootstrap_super_admin` با موبایل و رمز خودش؛ وارد کردن شماره کارت واریز در «تنظیمات مالی».
2. **انجام شد (۲۲ آذر ۱۴۰۵):** مرحله‌ی ۵ — جزئیات در «ظاهر و تم». سرویس‌ورکر در پنجره‌ی مرورگر داخلی اپ Claude ثبت نمی‌شود (خطای ناشناخته؛ `sw.js` با ۲۰۰ می‌آید و در Chrome معمولی کار می‌کند) — اگر روی گوشی واقعی هم نصب نشد، بررسی شود.
3. **پیامک یادآور در هیچ‌جا پیاده نشده** ولی در پلن‌ها فروخته می‌شود (اکستنشن `reminders`). نیاز به سرویس پیامک ایرانی (مثلاً کاوه‌نگار) و کلید API از سپهر.
4. درگاه پرداخت آنلاین (سپهر گفته بعداً می‌خواهد) — فعلاً کارت‌به‌کارت؛ ساختار سفارش آماده است.
5. دسترسی از ایران: Supabase و GitHub Pages گاهی بدون VPN کند/بسته‌اند؛ اگر مشتری‌ها مشکل داشتند، انتقال به سرور ایرانی.
6. فایل‌های نسخه‌ی Gemini (`src/app/api`، `src/app/s/[slug]`، `src/lib/db.ts`) را Claude نمی‌تواند پاک کند؛ `FIRST_SETUP.bat` و `DEPLOY.bat` آن‌ها را به پوشه‌ی `_to_delete` (نادیده در git) منتقل می‌کنند، چون با خروجی استاتیک build را خراب می‌کنند. `DEPLOY.bat` پوشه‌ی کش `.next` را هم هر بار پاک می‌کند (تایپ‌های کهنه‌اش typecheck را خراب می‌کرد). باقی‌مانده‌های بی‌اثر: `data/`، `public/*.svg` قدیمی، `graphify-out/`.
