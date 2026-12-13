"use client";

import { useState } from "react";
import { SalonNotebookAdmin } from "@/components/salon-admin/SalonNotebookAdmin";
import { createDemoBackend } from "@/lib/backend/demo";

export default function SalonDemoPage() {
  const [backend] = useState(() => createDemoBackend(true));
  return <SalonNotebookAdmin slug="rosegold" isDemo backend={backend} />;
}
