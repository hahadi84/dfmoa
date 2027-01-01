"use client";

import { useEffect, useMemo, useState } from "react";
import { useObservationTime } from "./use-observation-clock";
import { quoteRows } from "@/lib/compare-board";
import type { ComparisonData } from "@/lib/comparison-data";
import { products, getStoreById } from "@/lib/site-data";

const catalog = new Map(products.map(product => [product.id, product]));

function validFeed(feed: ComparisonData) {
  if (!Array.isArray(feed?.rows) || !Number.isFinite(feed.asOf)) return false;
  const seen = new Set<string>();
  return feed.rows.every(row => {
    const item = catalog.get(row?.id);
    if (!item || item.slug !== row.slug || item.categorySlug !== row.category || seen.has(item.id)) return false;
    seen.add(item.id);
    return Number.isSafeInteger(row.count) && row.count >= 0 && Array.isArray(row.quotes)
      && row.quotes.every(q => q && getStoreById(q.storeId) && typeof q.observedAt === "string"
        && Number.isFinite(Date.parse(q.observedAt)) && Number.isSafeInteger(q.krwPrice) && q.krwPrice > 0);
  });
}

// Prices, demand and category totals update together, even between weekly releases.
export function useComparisonPrices(initial: ComparisonData, builtAt = initial.asOf) {
  const { now, ready } = useObservationTime(builtAt);
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch("/api/comparison-prices", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!response.ok) throw new Error("No comparison data");
        const next: ComparisonData = await response.json();
        if (!validFeed(next)) throw new Error("Invalid comparison data");
        if (!controller.signal.aborted) {
          setData(previous => {
            // Only carry photos forward for the same SKU, never its price or stock.
            const photos = new Map(previous.rows.map(row => [row.id, row.image]));
            const rows = next.rows.map(row => ({ ...row, image: row.image ?? photos.get(row.id) ?? null }));
            return { ...next, rows };
          });
          setFailed(response.headers.get("X-Review-Fallback") === "1");
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    }
    refresh();
    const interval = setInterval(refresh, 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const rows = useMemo(() => quoteRows(data.rows, now), [data.rows, now]);
  return { rows, demandAt: data.demandAt, now, failed, ready };
}
