"use client";

import { useEffect, useState } from "react";

export function useObservationClock(initialTime: number, enabled = true) {
  return useObservationTime(initialTime, enabled).now;
}

// The initial HTML may be served several days after the weekly static build.
export function useObservationTime(initialTime: number, enabled = true) {
  const [reading, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, initialTime]);
  return { now: reading ?? initialTime, ready: reading !== null };
}
