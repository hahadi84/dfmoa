import { selectCollectedPrices } from "./price-display";
import { formatSnapshotTimestamp, type getSnapshotPriceLine } from "./price-snapshot-view";
import type { LiveOffer } from "./search-types";
import { formatKrw, getStoreById, type Product } from "./site-data";

export const categoryWhiskyIds = { ballantines: "p25", johnnieWalker: "p26", royalSalute: "p29" };

export type CategoryProduct = {
  product: Product;
  price: ReturnType<typeof getSnapshotPriceLine>;
  collectedOffers?: LiveOffer[];
};

export function isListedCategoryProduct(row: CategoryProduct) {
  return row.collectedOffers !== undefined || Boolean(row.price.observedAt);
}

export function getWhiskyCategoryPrice(productId: string, observations: LiveOffer[], now: number): CategoryProduct["price"] {
  const dated = observations.filter((offer): offer is LiveOffer & { observedAt: string } => Boolean(offer.observedAt));
  const offers = selectCollectedPrices(productId, dated, now);
  const lowest = offers[0];
  if (!lowest) return { text: "최근 확인가 없음", imageUrl: null, observedAt: null };

  const label = (offer: LiveOffer) => `${getStoreById(offer.storeId)?.shortName ?? offer.storeId} ${formatKrw(offer.krwPrice)}`;
  const highest = offers[offers.length - 1];
  const price = offers.length === 1
    ? label(lowest)
    : `최저 ${label(lowest)} · 최고 ${label(highest)} · 차액 ${formatKrw(highest.krwPrice - lowest.krwPrice)}`;
  const observedAt = offers.reduce((latest, offer) =>
    Date.parse(offer.observedAt) > Date.parse(latest) ? offer.observedAt : latest, lowest.observedAt);
  return {
    text: `${price} · ${offers.length === 1 ? "확인" : "최근 확인"} ${formatSnapshotTimestamp(observedAt)} KST`,
    imageUrl: lowest.imageUrl ?? null,
    observedAt,
  };
}
