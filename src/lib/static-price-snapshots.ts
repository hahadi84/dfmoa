import fs from "node:fs";
import path from "node:path";
import { products, stores, type StoreId } from "@/lib/site-data";
import { filterVerifiedSnapshot } from "@/lib/product-offer-validation.mjs";
import { observationState } from "./observation-policy.mjs";
import type { Product } from "@/lib/site-data";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";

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
};

export function readSearchObservations() {
  const byProduct: Record<string, SearchObservation[]> = {};
  for (const product of products) {
    const snapshot = readProductPriceSnapshot(product.id);
    if (!snapshot || snapshot.productId !== product.id || snapshot.productSlug !== product.slug) continue;

    for (const store of stores) {
      const source = snapshot.sources[store.id];
      if (source?.status !== "ok") continue;

      let latest: SearchObservation | undefined;
      for (const item of source.items) {
        const priceKrw = item.priceKrw;
        const observedAt = item.fetchedAt ?? source.fetchedAt;
        if (!observedAt || observationState(observedAt) === "unknown" ||
            typeof priceKrw !== "number" || !Number.isFinite(priceKrw) || priceKrw <= 0) continue;

        const time = Date.parse(observedAt);
        const previousTime = latest ? Date.parse(latest.observedAt) : -Infinity;
        if (!latest || time > previousTime || (time === previousTime && priceKrw < latest.priceKrw)) {
          latest = { storeId: store.id, title: item.title, priceKrw, conditionalPriceKrw: item.conditionalPriceKrw, observedAt };
        }
      }
      if (latest) (byProduct[product.id] ??= []).push(latest);
    }
  }
  return byProduct;
}
