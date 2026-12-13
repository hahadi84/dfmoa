import { selectCollectedPrices, usesCollectedComparison } from "./price-display";
import { observationState } from "./observation-policy.mjs";
import type { LiveOffer } from "./search-types";

// Inputs are verified guest prices from the static build or the collected-prices endpoint.
export function recentOffers(id: string, offers: LiveOffer[], now: number) {
  if (usesCollectedComparison(id)) return selectCollectedPrices(id, offers, now);
  return offers.filter(row => observationState(row.observedAt, now) === "recent")
    .sort((a, b) => a.krwPrice - b.krwPrice);
}
