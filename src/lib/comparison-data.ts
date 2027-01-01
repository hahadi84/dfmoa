import { preparePriceSnapshot } from "./product-offer-validation.mjs";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import type { ProductPriceSnapshot } from "./price-snapshot-types";
import type { StoreChecks } from "./recent-offers";
import { products } from "./site-data";

type Demand = { generatedAt: string | null; windowDays: number; metric: string; products: { productSlug: string; count: number }[] };
type Input = { snapshots: ProductPriceSnapshot[]; demand: Demand };

export function comparisonData({ snapshots, demand }: Input, checks?: StoreChecks, now = Date.now()) {
  if (!Array.isArray(snapshots) || !Array.isArray(demand.products) ||
    demand.windowDays !== 7 || demand.metric !== "daily_tab_product_searches") throw new Error("Invalid comparison data");
  const entries = new Map(snapshots.map(snapshot => [snapshot.productId, snapshot]));
  const searches = new Map(demand.products.map(row => [row.productSlug, row.count]));
  const rows = products.flatMap(product => {
    const snapshot = entries.get(product.id) ?? (checks?.some(row => row.productId === product.id)
      ? { productId: product.id, productSlug: product.slug, categorySlug: product.categorySlug, query: product.query, sources: {} } : null);
    if (!snapshot || snapshot.productSlug !== product.slug) return [];
    const verified = preparePriceSnapshot(product, snapshot, now, checks);
    const { offers, productImageUrl } = buildSearchResultFromSnapshot(product, verified, checks, now);
    const quotes = offers.flatMap(({ storeId, observedAt, krwPrice }) =>
      observedAt ? [{ storeId, observedAt, krwPrice }] : []);
    if (!quotes.length) return [];
    const count = searches.get(product.slug) ?? 0;
    return [{
      id: product.id, name: product.query, slug: product.slug, category: product.categorySlug,
      volume: product.volume, count: Number.isSafeInteger(count) && count > 0 ? count : 0,
      image: productImageUrl ?? null, quotes,
    }];
  });
  return { asOf: now, demandAt: demand.generatedAt, rows };
}

export type ComparisonData = ReturnType<typeof comparisonData>;
export type ComparisonItem = ComparisonData["rows"][number];
