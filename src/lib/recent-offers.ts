import { getPriceDisplay, selectCollectedPrices, usesCollectedComparison } from "./price-display";
import { COMPARISON_WINDOW_MS, observationState } from "./observation-policy.mjs";
import type { LiveOffer } from "./search-types";

export type StoreChecks = typeof import("../../data/official-store-checks.json");

// Inputs are verified guest prices from the static build or the collected-prices endpoint.
export function recentOffers(id: string, offers: LiveOffer[], now: number, reviews?: StoreChecks) {
  if (usesCollectedComparison(id)) return selectCollectedPrices(id, offers, now, reviews);
  const eligible = offers.filter(row => Number.isFinite(row.krwPrice) && row.krwPrice > 0 &&
    observationState(row.observedAt, now) === "recent");
  const latest = Math.max(...eligible.map(row => Date.parse(row.observedAt!)));
  return eligible.filter(row => latest - Date.parse(row.observedAt!) <= COMPARISON_WINDOW_MS)
    .sort((a, b) => a.krwPrice - b.krwPrice);
}

// Use the destination page's display rule for both exported and refreshed cards.
export function relatedProductOffer(id: string, offers: LiveOffer[], now: number, reviews?: StoreChecks): LiveOffer | undefined {
  const available = offers.filter(offer => offer.status !== "soldout");
  return getPriceDisplay(recentOffers(id, available, now, reviews)).representative;
}
