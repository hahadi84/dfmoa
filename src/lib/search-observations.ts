import type { StoreId } from "./site-data";
import type { LiveOffer } from "./search-types";
import { observationState } from "./observation-policy.mjs";

export type SearchObservation = {
  storeId: StoreId;
  title: string;
  priceKrw: number;
  conditionalPriceKrw?: number;
  observedAt: string;
  offer?: LiveOffer;
};

export function getSearchObservations(offers: LiveOffer[], includeOffer = true): SearchObservation[] {
  const latest = new Map<StoreId, SearchObservation>();
  for (const offer of offers) {
    const time = offer.observedAt;
    if (!time || observationState(time) === "unknown") continue;
    const previous = latest.get(offer.storeId);
    if (previous && (Date.parse(previous.observedAt) > Date.parse(time) ||
        (Date.parse(previous.observedAt) === Date.parse(time) && previous.priceKrw <= offer.krwPrice))) continue;
    latest.set(offer.storeId, {
      storeId: offer.storeId, title: offer.title, priceKrw: offer.krwPrice,
      conditionalPriceKrw: offer.conditionalPriceKrw, observedAt: time, offer: includeOffer ? offer : undefined,
    });
  }
  return [...latest.values()];
}
