// Joins supabase/migrations/*.sql into supabase/complete_setup.sql (for a brand-new
// Supabase project: one paste instead of five). Run: npm run sql:bundle
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort();
const header = `-- ==============================================================================
-- سالن‌یار | راه‌اندازی کامل (همه‌ی مایگریشن‌ها پشت سر هم)
-- این فایل خودکار ساخته می‌شود (npm run sql:bundle) — مستقیم ویرایش نکنید.
-- شامل: ${files.join("، ")}
-- اجرای دوباره‌اش بی‌خطر است و هیچ داده‌ای را پاک نمی‌کند.
-- ==============================================================================\n\n`;
const body = files.map((f) => `-- >>>>>>>>>> ${f}\n${readFileSync(`${dir}/${f}`, "utf8")}\n`).join("\n");
writeFileSync("supabase/complete_setup.sql", header + body);
console.log(`complete_setup.sql written from ${files.length} files`);
