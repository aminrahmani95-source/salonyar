import type { Metadata, Viewport } from "next";
// فونت وزیرمتن به‌صورت محلی (بدون وابستگی به Google Fonts که در ایران قابل اعتماد نیست)
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { ClientBootstrap } from "@/components/shared/ClientBootstrap";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { SELF_HEAL_SCRIPT } from "@/lib/selfHeal";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "سالن‌یار | پلتفرم ماژولار مدیریت و نوبت‌دهی آرایشگاه‌ها",
  description: "سیستم مادر مدیریت سالن‌های زیبایی با اکستنشن‌های اختصاصی و سهمیه‌بندی سرور",
  manifest: `${base}/manifest.webmanifest`,
  icons: {
    icon: `${base}/icon-192.png`,
    apple: `${base}/apple-touch-icon.png`,
  },
  appleWebApp: { capable: true, title: "سالن‌یار", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#26131B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        {/* تم روشن/تیره را قبل از نمایش صفحه اعمال می‌کند (بدون چشمک سفید) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* اگر بعد از آپلود فایل ظاهر یا آیکونی خالی رسید، خودش درستش می‌کند */}
        <script dangerouslySetInnerHTML={{ __html: SELF_HEAL_SCRIPT }} />
      </head>
      <body className="font-sans bg-canvas text-ink antialiased selection:bg-brand-fill selection:text-white">
        <ClientBootstrap />
        {children}
      </body>
    </html>
  );
}
