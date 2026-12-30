import { formatObservationTime, observationState } from "../src/lib/observation-policy.mjs";
import { pilotBottle } from "../src/lib/whisky-pilot.mjs";
import { shillaCollectionDetail, shillaDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { hasPublicPriceEvidence, preparePriceSnapshot } from "../src/lib/product-offer-validation.mjs";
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

// A failed read must not replace the last good aggregate or restart its 48h clock.
export async function resolveSearchDemand(readLive, readSaved, knownSlugs, now = Date.now()) {
  try {
    return { origin: "live", demand: validateSearchDemand(await readLive(), knownSlugs, now) };
  } catch (error) {
    try {
      return { origin: "saved", demand: validateSearchDemand(readSaved(), knownSlugs, now), error };
    } catch {
      return { origin: "catalog", demand: null, error };
    }
  }
}

const temporarySearchFailure = /^(?:HTTP (?:403|406|429|5\d\d)|fetch failed|타임아웃|network_error|The operation was aborted due to timeout)$/;

// A failed search supplies no new price or stock information. Only reuse a
// verified public observation from the same search until its original expiry.
function recentShillaSearchItems(product, previous, current) {
  const prior = previous.sources.shilla;
  const attempt = current.sources.shilla;
  const now = Date.parse(attempt.fetchedAt);
  if (!product || !Number.isFinite(now) || ![previous, current].every(snapshot =>
    snapshot.productId === product.id && snapshot.productSlug === product.slug)) return [];
  const paused = attempt.error === "search_paused";
  if (attempt.queryAttempted !== !paused || attempt.store !== "shilla" || prior.store !== "shilla" ||
      !attempt.searchUrl?.startsWith("https://www.shilladfs.com/estore/kr/ko/search?") ||
      attempt.searchUrl !== prior.searchUrl || !(Date.parse(prior.fetchedAt) <= now)) return [];
  if (prior.status !== "ok" && !(prior.status === "error" &&
      ((temporarySearchFailure.test(prior.error) && Date.parse(prior.lastCheckedAt) <= now) ||
       (prior.error === "search_paused" && Date.parse(prior.pausedAt) <= now)))) return [];

  const items = prior.items.filter(item => item.priceBasis === "guest" &&
    Number.isFinite(item.priceKrw) && item.priceKrw > 0 && Date.parse(item.fetchedAt) <= now &&
    observationState(item.fetchedAt, now) === "recent");
  const verified = preparePriceSnapshot(product, {
    productId: product.id, sources: { shilla: { ...prior, items } },
  }, now);
  // Manual store checks may suppress an old offer, but must not enter the automated feed.
  return verified.sources.shilla.items.filter(item => /^shilla-\d+$/.test(item.id) && !item.observationMethod);
}

export function mergeSnapshotAfterFailure(previous, current, product) {
  const sources = Object.fromEntries(Object.entries(current.sources).map(([key, source]) => {
    const prior = previous?.sources?.[key];
    if (source.status !== "error" || source.items?.length || !prior?.items?.length) return [key, source];
    // A failed anonymous detail request does not invalidate a previously observed public sale price.
    const route = key === "shilla" && shillaCollectionDetail(current.productId);
    const detail = key === "shilla" ? (route?.url === source.searchUrl ? route : shillaDetail(current.productId)) :
      key === "shinsegae" && shinsegaeDetail(current.productId);
    if (detail && source.searchUrl !== detail.url) return [key, source];
    const error = source.error ?? "";
    // A stock notice is a successful inventory observation, not a transport failure.
    if (error === "sold_out" || error === "stock_unverified" || (!detail && error === "HTTP 401")) return [key, source];
    // A paused route is not a new inventory check. For a search-to-detail
    // migration, carry over only the same verified SKU within its original TTL.
    const paused = error === "detail_paused" && source.queryAttempted === false;
    if (detail && key === "shilla" && (paused || !shillaDetail(current.productId))) {
      const now = Date.parse(source.fetchedAt);
      if (!product || prior.store !== key || source.store !== key ||
          ![previous, current].every(s => s.productId === product.id && s.productSlug === product.slug) ||
          !(Date.parse(prior.fetchedAt) <= now) ||
          !(paused || (source.queryAttempted && /^(?:HTTP (?:403|406|429|5\d\d)|fetch failed|타임아웃|The operation was aborted due to timeout)$/.test(error)))) return [key, source];
      const items = preparePriceSnapshot(product, previous, now).sources.shilla.items.filter(item =>
        !item.observationMethod && item.id === "shilla-" + detail.sku && item.manufacturerRef === detail.ref &&
        Date.parse(item.fetchedAt) <= now && observationState(item.fetchedAt, now) === "recent");
      const checked = paused ? { pausedAt: source.fetchedAt, lastCheckedAt: prior.lastCheckedAt ?? prior.fetchedAt }
        : { lastCheckedAt: source.fetchedAt };
      return [key, items.length ? { ...source, ...checked, items, fetchedAt: prior.fetchedAt } : source];
    }
    if (!detail && key === "shilla" && (temporarySearchFailure.test(error) || error === "search_paused")) {
      const items = recentShillaSearchItems(product, previous, current);
      const checked = error === "search_paused"
        ? { pausedAt: source.fetchedAt, lastCheckedAt: prior.lastCheckedAt ?? prior.fetchedAt }
        : { lastCheckedAt: source.fetchedAt };
      return [key, items.length ? { ...source, ...checked, items, fetchedAt: prior.fetchedAt } : source];
    }
    const accessFailure = detail && /^(?:(?:request_failed_|HTTP )(?:401|403|406|429)|cookie_or_login_required)$/.test(error);
    const excluded = /match|policy|robots|cookie|login|403|406/.test(error) || (detail && /^request_failed_4\d\d$/.test(error));
    if ((excluded || (detail && /^HTTP 4\d\d$/.test(error))) && !accessFailure) return [key, source];
    const items = prior.items.filter(item => (!detail || hasPublicPriceEvidence(current.productId, key, item)) &&
      (!pilotBottle(current.productId) || observationState(item.fetchedAt ?? prior.fetchedAt, Date.parse(source.fetchedAt)) === "recent"));
    return [key, items.length ? { ...source, lastCheckedAt: source.fetchedAt, items, fetchedAt: prior.fetchedAt } : source];
  }));
  // A targeted recovery has no new information about other stores.
  if (previous?.productId === current.productId && previous?.productSlug === current.productSlug) {
    for (const [store, prior] of Object.entries(previous?.sources ?? {})) {
      if (!Object.hasOwn(sources, store)) sources[store] = prior;
    }
  }
  const fetchedAt = Object.values(sources).filter((source) => source.items?.length)
    .map((source) => source.fetchedAt).filter(Boolean).sort((left, right) => Date.parse(left) - Date.parse(right)).at(-1) ?? null;
  return { ...current, sources, fetchedAt,
    updatedAtLabel: fetchedAt ? `${formatObservationTime(fetchedAt)} 기준` : null };
}
