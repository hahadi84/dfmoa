"use client";

import { useEffect, useMemo, useState } from "react";
import type { StoreChecks } from "@/lib/recent-offers";
import type { SearchApiResponse } from "@/lib/search-types";

export type Collection = { productId: string; checks?: StoreChecks; reviewVersion?: string; result?: SearchApiResponse; unavailable?: boolean; fallback?: boolean };
type Collections = Partial<Record<string, Collection>>;

export function useCollectedPrices(productId?: string) {
  const ids = useMemo(() => productId ? [productId] : [], [productId]);
  const collections = usePriceCollections(ids);
  return productId ? collections[productId] : undefined;
}

/** Only refresh the products on screen. A failed retailer lookup must not replace its last known observation. */
export function usePriceCollections(ids: readonly string[]) {
  const [collections, setCollections] = useState<Collections>({});
  useEffect(() => {
    if (!ids.length) return;
    const controller = new AbortController();
    const pending = new Set<string>();
    async function load(productId: string) {
      if (pending.has(productId)) return;
      pending.add(productId);
      try {
        const response = await fetch("/api/collected-prices/" + encodeURIComponent(productId), {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) throw new Error("Collection unavailable");
        const data: Collection = await response.json();
        data.fallback = response.headers.get("X-Review-Fallback") === "1";
        if (data.productId !== productId || !Array.isArray(data.result?.offers)) throw new Error("Invalid collection");
        if (!controller.signal.aborted) setCollections(previous => ({ ...previous, [productId]: data }));
      } catch {
        if (!controller.signal.aborted) setCollections(previous => ({
          ...previous, [productId]: { ...previous[productId], productId, unavailable: true },
        }));
      } finally {
        pending.delete(productId);
      }
    }
    function refresh() {
      if (!document.hidden) ids.forEach(load);
    }
    refresh();
    const interval = window.setInterval(refresh, 5 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ids]);
  return collections;
}
