import checks from "../../data/official-store-checks.json" with { type: "json" };
import { observationState } from "./observation-policy.mjs";

// Only the dated, manually verified public listing can supply an offer without a retailer SKU.
export function matchesReviewedListing(productId, store, offer, reviews = checks) {
  return reviews.some(row => !row.soldOut && row.productId === productId && row.store === store &&
    row.id === offer.id && row.url === offer.priceEvidenceUrl && row.title === offer.title &&
    row.brand === offer.brand && row.checkedAt === (offer.fetchedAt ?? offer.observedAt) &&
    row.priceKrw === (offer.priceKrw ?? offer.krwPrice) && row.priceUsd === (offer.priceUsd ?? offer.usdPrice));
}

export function soldOutChecks(productId, now, reviews = checks) {
  const latest = new Map();
  for (const row of reviews) {
    if (row.productId !== productId || observationState(row.checkedAt, now) !== "recent") continue;
    const prior = latest.get(row.store);
    if (!prior || Date.parse(row.checkedAt) > Date.parse(prior.checkedAt)) latest.set(row.store, row);
  }
  return [...latest.values()].filter(row => row.soldOut);
}

// Keep reviews separate from scheduled feeds. A failed request never changes the observation time.
// Preserve a more recent verified listing. A superseded price can't return after a stock notice expires.
/** @template T @param {T} snapshot @param {number} [now] @param {typeof checks} [reviews] @returns {T} */
export function applyStoreChecks(snapshot, now = Date.now(), reviews = checks) {
  if (!snapshot?.sources) return snapshot;
  const sources = { ...snapshot.sources };
  for (const row of reviews) {
    if (row.productId !== snapshot.productId || observationState(row.checkedAt, now) === "unknown") continue;
    const prior = sources[row.store];
    if (["sold_out", "stock_unverified"].includes(prior?.error) &&
        Date.parse(prior.fetchedAt) >= Date.parse(row.checkedAt)) continue;
    const newer = prior?.items?.some(item =>
      Date.parse(item.fetchedAt ?? prior.fetchedAt) > Date.parse(row.checkedAt));
    if (newer) continue;
    const imageUrl = prior?.items?.find(item => item.id === row.id)?.imageUrl;
    const items = row.soldOut ? [] : [{
      id: row.id, title: row.title, brand: row.brand, manufacturerRef: row.manufacturerRef,
      priceKrw: row.priceKrw, priceUsd: row.priceUsd, priceBasis: "guest", imageUrl,
      fetchedAt: row.checkedAt, observationMethod: "official_page_review", url: row.url, priceEvidenceUrl: row.url,
    }];
    sources[row.store] = {
      store: row.store, status: row.soldOut ? "error" : "ok", items, fetchedAt: row.checkedAt,
      searchUrl: row.url, error: row.soldOut ? (observationState(row.checkedAt, now) === "recent" ? "sold_out" : "stock_unverified") : null,
    };
  }
  return { ...snapshot, sources };
}
