import fs from "node:fs";
import path from "node:path";
import { products } from "@/lib/site-data";
import { preparePriceSnapshot } from "@/lib/product-offer-validation.mjs";
import { usesCollectedComparison } from "./price-display";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import { getSearchObservations, type SearchObservation } from "./search-observations";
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
    const snapshot = JSON.parse(fs.readFileSync(filePath, "utf8")) as ProductPriceSnapshot;
    if (snapshot.productId !== product.id || snapshot.productSlug !== product.slug) return null;
    return preparePriceSnapshot(product, snapshot);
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

// Only expose verified photos. Stock and offer expiry do not change the product identity.
export function readProductImageUrls(items: Product[]) {
  const urls: Record<string, string> = {};
  for (const { id } of items) {
    const url = readProductPriceSnapshot(id)?.productImage?.imageUrl;
    if (url) urls[id] = url;
  }
  return urls;
}

export function readSearchObservations() {
  const byProduct: Record<string, SearchObservation[]> = {};
  const productImages: Record<string, string> = {};
  for (const product of products) {
    const snapshot = readProductPriceSnapshot(product.id);
    if (!snapshot || snapshot.productId !== product.id || snapshot.productSlug !== product.slug) continue;
    const result = buildSearchResultFromSnapshot(product, snapshot);
    if (result.productImageUrl) productImages[product.id] = result.productImageUrl;
    const rows = getSearchObservations([...result.offers, ...(result.historicalOffers ?? [])], usesCollectedComparison(product.id));
    if (rows.length) byProduct[product.id] = rows;
  }
  return { observations: byProduct, productImages };
}
