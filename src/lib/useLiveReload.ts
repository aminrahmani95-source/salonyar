"use client";

import { useEffect, useRef } from "react";
import type { Backend } from "./backend";
import type { ChangeTopic } from "./backend/types";

/**
 * Re-runs `reload` when the server reports a change (Realtime), when the user
 * comes back to the tab after a while (phones drop connections in the
 * background) and when the internet comes back. Several changes in a row
 * cause only one reload.
 */
export function useLiveReload(
  backend: Backend,
  topics: ChangeTopic[],
  salonId: string | null,
  reload: () => Promise<void> | void,
  enabled = true
): void {
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);
  const topicsKey = topics.join(",");

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reloadRef.current(), 400);
    };
    const unsubs = topicsKey
      .split(",")
      .filter(Boolean)
      .map((t) => backend.subscribe(t as ChangeTopic, salonId, schedule));

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20_000) schedule();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", schedule);
    return () => {
      if (timer) clearTimeout(timer);
      unsubs.forEach((u) => u());
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", schedule);
    };
  }, [backend, topicsKey, salonId, enabled]);
}
