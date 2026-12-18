"use client";

import { useEffect, useState } from "react";

// Static exports must not leave a past promotion in the initial HTML.
// Check again on back/forward restoration and when a background tab reopens.
export function useFareClock(expirations: number[]) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const deadlines = expirations.filter(t => t > time);
      timer = window.setTimeout(refresh, Math.min(3600000, ...deadlines.map(t => t - time)));
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [expirations]);
  return now;
}
