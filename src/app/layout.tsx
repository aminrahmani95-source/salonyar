import type { Metadata, Viewport } from "next";
// فونت وزیرمتن به‌صورت محلی (بدون وابستگی به Google Fonts که در ایران قابل اعتماد نیست)
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { ClientBootstrap } from "@/components/shared/ClientBootstrap";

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
    <html lang="fa" dir="rtl">
      <body className="font-sans bg-[#FCF8F7] text-[#26131B] antialiased selection:bg-[#8B324F] selection:text-white">
        <ClientBootstrap />
        {children}
      </body>
    </html>
  );
}
