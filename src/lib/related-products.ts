import { findOtherSpecs } from "./catalog-variants";
import { sharedProductGroup } from "./product-groups";
import { observationState } from "./observation-policy.mjs";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import { getProductsByCategory, type Product } from "./site-data";
import { readProductPriceSnapshot } from "./static-price-snapshots";
import type { LiveOffer } from "./search-types";

type Quote = Pick<LiveOffer, "storeId" | "observedAt" | "krwPrice">;
export type RelatedProduct = Pick<Product, "id" | "slug"> & {
  label: string;
  reason: string;
  productImageUrl?: string;
  quote?: Quote;
};

function affinity(source: Product, other: Product): [number, string] {
  const group = sharedProductGroup(source, other);
  if (group) return [group.ids.length === 2 ? 10 : 8, group.reason];
  if (other.brand === source.brand) return [5, `${source.brand} 다른 모델`];
  if (other.volume === source.volume && /^\d+(ml|g)$/i.test(other.volume)) return [4, `같은 ${other.volume} 규격`];
  return [0, other.brand];
}

// Build a small, stable set of links on the server. Other sizes already have their own navigation.
export function getRelatedProducts(product: Product, now: number): RelatedProduct[] {
  const skip = new Set([product.id, "p9", ...findOtherSpecs(product.query).map(p => p.id)]);
  const candidates = getProductsByCategory(product.categorySlug)
    .filter(other => !skip.has(other.id))
    .map(other => {
      const snapshot = readProductPriceSnapshot(other.id);
      const result = snapshot?.productSlug === other.slug && snapshot.productId === other.id
        ? buildSearchResultFromSnapshot(other, snapshot) : null;
      const offer = result?.offers.filter(row => observationState(row.observedAt, now) === "recent")
        .sort((a, b) => Date.parse(b.observedAt!) - Date.parse(a.observedAt!))[0];
      const [score, reason] = affinity(product, other);
      return { other, offer, productImageUrl: result?.productImageUrl, reason, score: score + (offer ? 7 : 0) };
    }).sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const related: RelatedProduct[] = [];
  for (const { other, offer, reason, productImageUrl } of candidates) {
    const family = other.brand + "/" + (other.name.startsWith("Do Son ") ? "Do Son" : other.name);
    if (seen.has(family)) continue;
    seen.add(family);
    related.push({
      id: other.id, slug: other.slug, reason,
      label: /^[A-Z0-9-]+$/i.test(other.query) ? other.displayName : other.query,
      productImageUrl,
      quote: offer && { storeId: offer.storeId, krwPrice: offer.krwPrice, observedAt: offer.observedAt },
    });
    if (related.length === 3) break;
  }
  return related;
}
