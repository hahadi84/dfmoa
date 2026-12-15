import { createEmptyPriceRangeSummary } from "./search-types";
import { pilotBottle } from "./whisky-pilot.mjs";
import { shinsegaeDetail } from "./shinsegae-product-details.mjs";
export { selectPilotPrices, selectPilotPrices as selectCollectedPrices } from "./pilot-prices.mjs";
import type { LiveOffer } from "./search-types";

export function usesCollectedComparison(productId?: string) {
  return Boolean(productId && (pilotBottle(productId) || shinsegaeDetail(productId) || productId === "p9" || productId === "p12" || productId === "p17" || productId === "p29"));
}

export function getPriceDisplay(offers: LiveOffer[]) {
  const storeCount = new Set(offers.map((offer) => offer.storeId)).size;
  const representative = storeCount === 1
    ? offers.reduce((latest, offer) => offer.updatedAt > latest.updatedAt ? offer : latest)
    : offers[0];

  return { storeCount, representative };
}

export function buildPriceRangeSummary(offers: LiveOffer[]) {
  if (!offers.length) {
    return createEmptyPriceRangeSummary();
  }

  const sorted = [...offers].sort((left, right) => left.krwPrice - right.krwPrice);
  const lowestOffer = sorted[0];
  const highestOffer = sorted.at(-1) ?? lowestOffer;

  return {
    offerCount: sorted.length,
    lowestOffer: {
      storeId: lowestOffer.storeId,
      krwPrice: lowestOffer.krwPrice,
      usdPrice: lowestOffer.usdPrice,
    },
    highestOffer: {
      storeId: highestOffer.storeId,
      krwPrice: highestOffer.krwPrice,
      usdPrice: highestOffer.usdPrice,
    },
    spreadKrwPrice: Math.max(highestOffer.krwPrice - lowestOffer.krwPrice, 0),
  };
}
