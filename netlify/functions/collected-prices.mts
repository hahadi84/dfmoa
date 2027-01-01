import { products } from "../../src/lib/site-data";
import { buildSearchResultFromSnapshot } from "../../src/lib/price-snapshot-view";
import type { ProductPriceSnapshot } from "../../src/lib/price-snapshot-types";
import { preparePriceSnapshot } from "../../src/lib/product-offer-validation.mjs";
import { approvedReviews, readScheduled, reviewHeaders } from "./_shared/approved-reviews.mjs";
import type { StoreChecks } from "../../src/lib/recent-offers";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/prices/";
export default async function handler(request: Request, context?: { deploy: { context: string } }) {
  const id = new URL(request.url).pathname.split("/").pop();
  const product = products.find(row => row.id === id);
  if (!product) return new Response(null, { status: 404 });
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });

  try {
    const [response, reviews] = await Promise.all([
      readScheduled(source + product.id + ".json", product.id),
      approvedReviews(products, context),
    ]);
    const ledger: StoreChecks = reviews.rows;
    const rows = ledger.filter(row => row.productId === product.id);
    let raw: ProductPriceSnapshot = { productId: product.id, productSlug: product.slug,
      categorySlug: product.categorySlug, query: product.query, sources: {} };
    if (response.data) {
      raw = response.data;
      if (raw.productSlug !== product.slug) throw new Error("Wrong product snapshot");
    }
    const now = Date.now();
    const snapshot = preparePriceSnapshot(product, raw, now, rows);
    const result = buildSearchResultFromSnapshot(product, snapshot, rows, now);
    // Include only the evidence the client needs to re-validate the displayed
    // search listings and current stock notices when its local clock advances.
    const checks = rows.filter(row => {
      const source = snapshot.sources[row.store];
      if (source?.fetchedAt !== row.checkedAt) return false;
      if (row.soldOut) return source.error === "sold_out";
      return row.id.startsWith("review-") && result.offers.some(offer =>
        offer.id === row.id && offer.observedAt === row.checkedAt);
    });
    const fallback = reviews.fallback || response.fallback;
    return Response.json({ productId: product.id, result, checks, reviewVersion: reviews.version,
      unavailable: fallback }, { headers: reviewHeaders({ ...reviews, fallback }) });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/collected-prices/:id" };
