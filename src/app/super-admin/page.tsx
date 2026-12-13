"use client";

import { AuthGate } from "@/components/shared/AuthGate";
import { SuperAdminConsole } from "@/components/super-admin/SuperAdminConsole";

export default function SuperAdminPage() {
  return (
    <AuthGate
      role="super_admin"
      title="ورود به سیستم مادر"
      subtitle="مدیریت سالن‌ها، سفارش‌ها، سهمیه و اکستنشن‌ها — فقط مدیر کل"
    >
      {() => <SuperAdminConsole />}
    </AuthGate>
  );
}
