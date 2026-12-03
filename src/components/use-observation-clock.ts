"use client";

import { useEffect, useState } from "react";

export function useObservationClock(initialTime: number, enabled = true) {
  const [now, setNow] = useState(initialTime);
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, initialTime]);
  return now;
}
