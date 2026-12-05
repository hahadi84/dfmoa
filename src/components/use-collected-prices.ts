"use client";

import { useEffect, useState } from "react";
import type { SearchApiResponse } from "@/lib/search-types";

type Collection = { productId: string; result?: SearchApiResponse; unavailable?: boolean };

export function useCollectedPrices(productId?: string) {
  const [collection, setCollection] = useState<Collection>();

  useEffect(() => {
    if (!productId) return;
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (!productId || pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch("/api/collected-prices/" + encodeURIComponent(productId), { signal: controller.signal });
        if (!response.ok) throw new Error("Collection unavailable");
        const data: Collection = await response.json();
        if (data.productId !== productId || !Array.isArray(data.result?.offers)) throw new Error("Invalid collection");
        if (!controller.signal.aborted) setCollection(data);
      } catch {
        if (!controller.signal.aborted) setCollection(previous => ({
          productId, result: previous?.productId === productId ? previous.result : undefined, unavailable: true,
        }));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 5 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [productId]);

  return collection?.productId === productId ? collection : undefined;
}
