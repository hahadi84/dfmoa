import { products } from "../../src/lib/site-data";
import { buildSearchResultFromSnapshot } from "../../src/lib/price-snapshot-view";
import type { ProductPriceSnapshot } from "../../src/lib/price-snapshot-types";
import { filterVerifiedSnapshot } from "../../src/lib/product-offer-validation.mjs";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/prices/";
const headers = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, s-maxage=60",
};

export default async function handler(request: Request) {
  const id = new URL(request.url).pathname.split("/").pop();
  const product = products.find(row => row.id === id);
  if (!product) return new Response(null, { status: 404 });
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });

  try {
    const response = await fetch(source + product.id + ".json", { signal: AbortSignal.timeout(6000) });
    let snapshot: ProductPriceSnapshot | null = null;
    if (response.status !== 404) {
      if (!response.ok) throw new Error("Snapshot unavailable");
      const raw: ProductPriceSnapshot = await response.json();
      if (raw.productId !== product.id || raw.productSlug !== product.slug || !raw.sources ||
          typeof raw.sources !== "object" || Array.isArray(raw.sources) ||
          !Object.values(raw.sources).every(store => Array.isArray(store?.items))) {
        throw new Error("Invalid product snapshot");
      }
      snapshot = filterVerifiedSnapshot(product, raw);
    }
    return Response.json({ productId: product.id, result: buildSearchResultFromSnapshot(product, snapshot) }, { headers });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/collected-prices/:id" };
