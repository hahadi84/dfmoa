import { COMPARISON_WINDOW_MS, RECENT_OBSERVATION_MS, observationState } from "../src/lib/observation-policy.mjs";
import { preparePriceSnapshot, OFFER_VALIDATION_VERSION,
  hasPublicPriceEvidence, isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { validateSearchDemand } from "./search-demand.mjs";
import { canRecheck } from "./price-recovery.mjs";
import { shillaCollectionDetail } from "../src/lib/shinsegae-product-details.mjs";

const DAY = 24 * 3600_000;

// A later pause can remove an expired item from the snapshot. History is only
// a scheduling hint. It must never supply a current price or renew its date.
function recentlyLost(product, sources, records, now) {
  return records.some(record => record?.productId === product.id &&
    record.validationVersion === OFFER_VALIDATION_VERSION &&
    Object.entries(record.observations ?? {}).some(([store, row]) => {
      const source = sources[store];
      if (!source || source.status !== "error" || ["sold_out", "stock_unverified"].includes(source.error) ||
          row?.priceBasis !== "guest" || row.observationMethod || !(row.priceKrw > 0)) return false;
      const age = now - Date.parse(row.fetchedAt);
      const item = { ...row, id: row.itemId };
      return age > RECENT_OBSERVATION_MS && age <= 2 * RECENT_OBSERVATION_MS &&
        isVerifiedProductOffer(product, item) && hasPublicPriceEvidence(product.id, store, item);
    }));
}

function storeObservations(sources, now) {
  return Object.entries(sources).flatMap(([store, source]) => {
    if (source.status !== "ok" && !(source.status === "error" && source.lastCheckedAt)) return [];
    if (["sold_out", "stock_unverified"].includes(source.error)) return [];
    return (source.items ?? []).filter(item => Number.isFinite(item.priceKrw) && item.priceKrw > 0).map(item => ({
      store, time: item.fetchedAt ?? (source.status === "ok" ? source.fetchedAt : undefined),
    }));
  }).filter(row => observationState(row.time, now) !== "unknown")
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

// Use the board's time window. Several options from one shop count just once.
export function comparisonStores(product, raw, now = Date.now()) {
  if (raw?.productId !== product.id || raw.productSlug !== product.slug || !raw.sources) return new Set();
  const { sources } = preparePriceSnapshot(product, raw, now);
  const rows = storeObservations(sources, now);
  return new Set(rows.filter(row => observationState(row.time, now) === "recent" &&
    Date.parse(rows[0].time) - Date.parse(row.time) <= COMPARISON_WINDOW_MS).map(row => row.store));
}

// Rank products by the loss of their LAST price, not by the oldest retailer
// quote. Use the guest observation time, never a failed attempt's timestamp.
export function demandQueue(products, demand, snapshotFor, now = Date.now(), historyFor = () => []) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const { products: requested } = validateSearchDemand(demand, catalog, now);
  return requested.map(({ productSlug, count }) => {
    const product = catalog.get(productSlug);
    const raw = snapshotFor(product.id);
    const matches = raw?.productId === product.id && raw.productSlug === product.slug;
    const snapshot = matches ? raw : { productId: product.id, productSlug, sources: {} };
    const { sources } = preparePriceSnapshot(product, snapshot, now);
    const observations = storeObservations(sources, now);
    const last = observations[0];
    const latest = last && observationState(last.time, now) === "recent" ? last : undefined;
    const expires = latest ? Date.parse(latest.time) + RECENT_OBSERVATION_MS : 0;
    const soldOut = Object.keys(sources).filter(store => sources[store].error === "sold_out" &&
      observationState(sources[store].fetchedAt, now) === "recent");
    const automated = canRecheck(product);
    let reason = "missing";
    if (latest) reason = expires <= now + DAY ? "expiring" : "current";
    else if (now - Date.parse(last?.time) <= 2 * RECENT_OBSERVATION_MS ||
        (matches && recentlyLost(product, sources, historyFor(product.id), now))) reason = "expired";
    return { product, count, latest, expires, soldOut, automated, reason };
  });
}

export function prioritizedDemand(queue, { includeManual = false } = {}) {
  const rank = { expiring: 0, expired: 1, missing: 2, current: 3 };
  return queue.filter(row => includeManual || row.automated).sort((a, b) =>
    rank[a.reason] - rank[b.reason] ||
    (a.reason === "expiring" ? a.expires - b.expires : 0) ||
    b.count - a.count || a.expires - b.expires || a.product.slug.localeCompare(b.product.slug));
}

const isUrgent = row => row.reason === "expiring" || row.reason === "expired";

function canPairToday(product, raw, now) {
  if (!canRecheck(product) || raw?.productId !== product.id || raw.productSlug !== product.slug || !raw.sources) return false;
  const { sources } = preparePriceSnapshot(product, raw, now);
  const shilla = sources.shilla;
  if (shilla?.status === "disabled_by_policy" || ["sold_out", "stock_unverified", "cookie_or_login_required",
    "robots_or_terms_restricted", "retailer_rate_limit"].includes(shilla?.error)) return false;
  return storeObservations(sources, now).some(row => {
    const age = now - Date.parse(row.time);
    return row.store !== "shilla" && age >= 0 && age <= COMPARISON_WINDOW_MS;
  });
}

// Fixed comparisons still run once even if they also appear in demand.
export function morningTargets(products, priority, snapshotFor = () => null, now = Date.now()) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const detail = priority.find(row => shillaCollectionDetail(row.product.id));
  const slugs = new Set([
    ...priority.filter(isUrgent).map(row => row.product.slug),
    "ballantines-21-700ml", "johnnie-walker-blue-label-750ml",
    ...(detail ? [detail.product.slug] : []),
    "kiehls-ultra-facial-cream-125ml", "diptyque-do-son-edp-75ml",
    "diptyque-do-son-edt-50ml", "diptyque-do-son-edt-100ml", "citizen-tsuyosa-nj015",
    ...products.filter(product => canPairToday(product, snapshotFor(product.id), now)).map(product => product.slug),
    ...priority.map(row => row.product.slug),
  ]);
  return [...slugs].map(slug => catalog.get(slug)).filter(Boolean);
}

export function eveningTargets(products, priority, urgentOnly = false) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const preferred = urgentOnly ? priority.filter(isUrgent) : priority;
  const slugs = new Set(preferred.map(row => row.product.slug));
  if (!urgentOnly) for (const slug of catalog.keys()) slugs.add(slug);
  return [...slugs].map(slug => catalog.get(slug)).filter(Boolean);
}
