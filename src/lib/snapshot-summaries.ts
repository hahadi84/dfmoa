import { formatKrw, getStoreById, type Product, type StoreId } from "@/lib/site-data";
import { buildSearchResultFromSnapshot, formatSnapshotTimestamp, getSnapshotBestItem } from "@/lib/price-snapshot-view";
import type { LiveOffer } from "./search-types";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";
import { observationState } from './observation-policy.mjs';

export type LowestPriceSummary = {
  product: Product;
  storeName: string;
  priceKrw: number;
  priceLabel: string;
  imageUrl: string | null;
  timestamp: string;
  observedAt?: string | null;
};

export function hasSnapshotPrice(snapshot?: ProductPriceSnapshot | null) {
  return Boolean(getSnapshotBestItem(snapshot));
}

export function getLowestPriceSummary(product: Product, snapshot?: ProductPriceSnapshot | null) {
  const bestItem = getSnapshotBestItem(snapshot);
  const priceKrw = Number(bestItem?.item.priceKrw ?? 0);

  if (!bestItem || !priceKrw) {
    return null;
  }

  const store = getStoreById(bestItem.sourceId as StoreId);
  const observedAt = bestItem.observedAt;
  const timestamp = formatSnapshotTimestamp(observedAt);

  return {
    product,
    storeName: store?.shortName ?? bestItem.sourceId,
    priceKrw,
    priceLabel: `${formatKrw(priceKrw)}${observationState(observedAt) === 'historical' ? ' · 과거 관측가' : ''}`,
    imageUrl: snapshot?.productImage?.imageUrl ?? bestItem.item.imageUrl ?? null,
    timestamp,
    observedAt,
  } satisfies LowestPriceSummary;
}

export function summarizeOffer(product: Product, offer: LiveOffer, imageUrl = offer.imageUrl): LowestPriceSummary {
  return {
    product,
    storeName: getStoreById(offer.storeId)?.shortName ?? offer.storeId,
    priceKrw: offer.krwPrice,
    priceLabel: formatKrw(offer.krwPrice),
    imageUrl: imageUrl ?? null,
    timestamp: offer.updatedAt,
    observedAt: offer.observedAt,
  };
}

export function getLowestPriceSummaries(
  products: Product[],
  priceSnapshotsByProductId: Record<string, ProductPriceSnapshot | null>,
  limit = products.length
) {
  return products
    .flatMap((product) => {
      const snapshot = priceSnapshotsByProductId[product.id];
      // Match the comparison window and evidence checks used on the product page.
      const { offers: [offer], productImageUrl } = buildSearchResultFromSnapshot(product, snapshot);
      return offer ? [summarizeOffer(product, offer, productImageUrl)] : [];
    })
    .sort((left, right) => left.priceKrw - right.priceKrw)
    .slice(0, limit);
}
