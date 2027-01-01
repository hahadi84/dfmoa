import { COMPARISON_WINDOW_MS, RECENT_OBSERVATION_MS } from "./observation-policy.mjs";
import { hasPublicPriceEvidence } from "./product-offer-validation.mjs";

// Prefer the newest observation for each retailer, then compare the most recent 24-hour window.
/**
 * @template {{storeId:string, krwPrice:number, usdPrice:number, updatedAt?:string, observedAt?:string}} T
 * @param {string} productId
 * @param {T[]} offers
 * @param {number} now
 * @param {typeof import("../../data/official-store-checks.json")} [reviews]
 * @returns {T[]}
 */
export function selectPilotPrices(productId, offers, now, reviews) {
  const latest = new Map();
  for (const offer of offers) {
    const stamp = offer.observedAt ?? (/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(offer.updatedAt)
      ? offer.updatedAt.replace(" ", "T") + ":00+09:00" : offer.updatedAt);
    const time = Date.parse(stamp);
    if (!Number.isFinite(time) || time > now || now - time > RECENT_OBSERVATION_MS ||
        !(Number.isFinite(offer.krwPrice) && offer.krwPrice > 0 && Number.isFinite(offer.usdPrice) && offer.usdPrice > 0) || !hasPublicPriceEvidence(productId, offer.storeId, offer, reviews)) continue;
    const prior = latest.get(offer.storeId);
    if (!prior || time >= prior.time) latest.set(offer.storeId, { offer, time });
  }
  const rows = [...latest.values()];
  const newest = Math.max(...rows.map(row => row.time));
  return rows.filter(row => newest - row.time <= COMPARISON_WINDOW_MS)
    .map(row => row.offer).sort((left, right) => left.krwPrice - right.krwPrice);
}
