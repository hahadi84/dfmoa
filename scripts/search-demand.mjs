import { formatObservationTime, observationState } from "../src/lib/observation-policy.mjs";
import { pilotBottle } from "../src/lib/whisky-pilot.mjs";
import { shillaDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { hasPublicPriceEvidence } from "../src/lib/product-offer-validation.mjs";
export function validateSearchDemand(value, knownSlugs, now = Date.now()) {
  if (!value || value.windowDays !== 7 || value.metric !== "daily_tab_product_searches" ||
      !Array.isArray(value.products) || !Number.isFinite(Date.parse(value.generatedAt)) ||
      now - Date.parse(value.generatedAt) > 48 * 3_600_000 || Date.parse(value.generatedAt) > now + 60_000) {
    throw new Error("Invalid or stale internal search demand");
  }
  const counts = new Map();
  for (const item of value.products) {
    if (knownSlugs.has(item.productSlug) && Number.isSafeInteger(item.count) && item.count > 0) {
      counts.set(item.productSlug, Math.max(counts.get(item.productSlug) ?? 0, item.count));
    }
  }
  return { generatedAt: value.generatedAt, windowDays: 7, metric: value.metric,
    products: [...counts].map(([productSlug, count]) => ({ productSlug, count }))
      .sort((a, b) => b.count - a.count || a.productSlug.localeCompare(b.productSlug)) };
}

export function mergeSnapshotAfterFailure(previous, current) {
  const sources = Object.fromEntries(Object.entries(current.sources).map(([key, source]) => {
    const prior = previous?.sources?.[key];
    if (source.status !== "error" || source.items?.length || !prior?.items?.length) return [key, source];
    // A failed anonymous detail request does not invalidate a previously observed public sale price.
      const detail = key === "shilla" ? shillaDetail(current.productId) : key === "shinsegae" && shinsegaeDetail(current.productId);
    if (detail && source.searchUrl !== detail.url) return [key, source];
    const error = source.error ?? "";
    // A stock notice is a successful inventory observation, not a transport failure.
    if (error === "sold_out" || error === "stock_unverified") return [key, source];
      const accessFailure = detail && /^(?:(?:request_failed_|HTTP )(?:401|403|406|429)|cookie_or_login_required)$/.test(error);
    const excluded = /match|policy|robots|cookie|login|403|406/.test(error) || (detail && /^request_failed_4\d\d$/.test(error));
      if ((excluded || (detail && /^HTTP 4\d\d$/.test(error))) && !accessFailure) return [key, source];
    const items = prior.items.filter(item => (!detail || hasPublicPriceEvidence(current.productId, key, item)) &&
      (!pilotBottle(current.productId) || observationState(item.fetchedAt ?? prior.fetchedAt, Date.parse(source.fetchedAt)) === "recent"));
    return [key, items.length ? { ...source, lastCheckedAt: source.fetchedAt, items, fetchedAt: prior.fetchedAt } : source];
  }));
  const fetchedAt = Object.values(sources).filter((source) => source.items?.length)
    .map((source) => source.fetchedAt).filter(Boolean).sort((left, right) => Date.parse(left) - Date.parse(right)).at(-1) ?? null;
  return { ...current, sources, fetchedAt,
    updatedAtLabel: fetchedAt ? `${formatObservationTime(fetchedAt)} 기준` : null };
}
