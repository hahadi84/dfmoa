import fs from "node:fs";
import path from "node:path";
import { products, stores, type StoreId } from "@/lib/site-data";
import { filterVerifiedSnapshot } from "@/lib/product-offer-validation.mjs";
import { pilotBottle } from "./whisky-pilot.mjs";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import type { LiveOffer } from "./search-types";
import { observationState } from "./observation-policy.mjs";
import type { Product } from "@/lib/site-data";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";
import { scheduledHistoryPoints, summarizeHistory, type ScheduledHistoryRecord } from "./history-points";

const PRICE_DIR = path.join(process.cwd(), "data", "prices");

export function readProductPriceSnapshot(productId: string) {
  const filePath = path.join(PRICE_DIR, `${productId}.json`);

  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    const product = products.find(product => product.id === productId);
    if (!product) return null;
    return filterVerifiedSnapshot(product, JSON.parse(fs.readFileSync(filePath, "utf8")) as ProductPriceSnapshot);
  } catch {
    return null;
  }
}

export function readScheduledHistory(product: Product) {
  const file = path.join(process.cwd(), "data", "history", product.id + ".jsonl");
  const records: ScheduledHistoryRecord[] = [];
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row && typeof row === "object") records.push(row);
      } catch {
        // A truncated line must not discard the other observations.
      }
    }
  }
  return summarizeHistory(scheduledHistoryPoints(product, records), { type: "product", key: product.slug, label: product.query });
}

export function readPriceSnapshotsByProductId(products: Product[]) {
  return products.reduce<Record<string, ProductPriceSnapshot | null>>((acc, product) => {
    acc[product.id] = readProductPriceSnapshot(product.id);
    return acc;
  }, {});
}

export type SearchObservation = {
  storeId: StoreId;
  title: string;
  priceKrw: number;
  conditionalPriceKrw?: number;
  observedAt: string;
  offer?: LiveOffer;
};

export function readSearchObservations() {
  const byProduct: Record<string, SearchObservation[]> = {};
  for (const product of products) {
    const snapshot = readProductPriceSnapshot(product.id);
    if (!snapshot || snapshot.productId !== product.id || snapshot.productSlug !== product.slug) continue;

    const pilotOffers = pilotBottle(product.id) ? buildSearchResultFromSnapshot(product, snapshot).offers : [];
    for (const store of stores) {
      const source = snapshot.sources[store.id];
      if (!source || (source.status !== "ok" && !(source.lastCheckedAt && source.items?.length))) continue;

      let latest: SearchObservation | undefined;
      for (const item of source.items) {
        const priceKrw = item.priceKrw;
        const observedAt = item.fetchedAt ?? source.fetchedAt;
        if (!observedAt || observationState(observedAt) === "unknown" ||
            typeof priceKrw !== "number" || !Number.isFinite(priceKrw) || priceKrw <= 0) continue;

        const time = Date.parse(observedAt);
        const previousTime = latest ? Date.parse(latest.observedAt) : -Infinity;
        if (!latest || time > previousTime || (time === previousTime && priceKrw < latest.priceKrw)) {
          latest = { storeId: store.id, title: item.title, priceKrw, conditionalPriceKrw: item.conditionalPriceKrw, observedAt,
            offer: pilotOffers.find(offer => offer.storeId === store.id && offer.id === item.id) };
        }
      }
      if (latest) (byProduct[product.id] ??= []).push(latest);
    }
  }
  return byProduct;
}
