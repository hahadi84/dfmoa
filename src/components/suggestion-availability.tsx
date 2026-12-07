"use client";

import { useEffect, useState } from "react";
import type { LiveOffer } from "@/lib/search-types";
import { suggestionAvailability } from "@/lib/suggestion-availability.mjs";

// Each open list only loads its visible product options. Reuse overlapping queries.
const cache = new Map<string, { until: number; label: Promise<string> }>();
function readAvailability(id: string) {
  const cached = cache.get(id);
  if (cached && cached.until > Date.now()) return cached.label;
  const label = fetch("/api/collected-prices/" + encodeURIComponent(id), { signal: AbortSignal.timeout(8000) })
    .then(async response => {
      if (!response.ok) throw new Error("Collection unavailable");
      const data = await response.json();
      if (data.productId !== id || !Array.isArray(data.result?.offers)) throw new Error("Invalid collection");
      return suggestionAvailability(data.result.offers as LiveOffer[]);
    }).catch(() => "수집 상태 확인 불가");
  cache.set(id, { until: Date.now() + 60_000, label });
  return label;
}

export function SuggestionAvailability({ id }: { id: string }) {
  const [status, setStatus] = useState<{ id: string; label: string }>();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!document.hidden) void readAvailability(id).then(label => {
        if (active) setStatus({ id, label });
      });
    };
    const timer = window.setTimeout(refresh, 220);
    const interval = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id]);
  return <>{status?.id === id ? status.label : "수집 기록 확인 중"}</>;
}
