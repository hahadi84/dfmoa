import { COMPARISON_WINDOW_MS, RECENT_OBSERVATION_MS, observationState } from "../src/lib/observation-policy.mjs";
import { preparePriceSnapshot, OFFER_VALIDATION_VERSION,
  hasPublicPriceEvidence, isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { validateSearchDemand } from "./search-demand.mjs";
import { canRecheck } from "./price-recovery.mjs";
import { REQUIRED_TOTAL } from "./category-watchlist.mjs";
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
      automated: !item.observationMethod,
    }));
  }).filter(row => observationState(row.time, now) !== "unknown")
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

// Use the board's time window. Several options from one shop count just once.
export function comparisonWindow(product, raw, now = Date.now()) {
  const matches = raw?.productId === product.id && raw.productSlug === product.slug && raw.sources;
  const rows = matches ? storeObservations(preparePriceSnapshot(product, raw, now).sources, now) : [];
  const latest = Date.parse(rows[0]?.time);
  const active = rows.filter(row => observationState(row.time, now) === "recent" &&
    latest - Date.parse(row.time) <= COMPARISON_WINDOW_MS);
  const stores = new Set(active.map(row => row.store));
  // A fresh second quote can recover a single-store row only within 24h of the first.
  const pairUntil = stores.size === 1 ? latest + COMPARISON_WINDOW_MS : null;
  function otherStoreDeadline(store) {
    const other = active.find(row => row.store !== store);
    return other ? Date.parse(other.time) + COMPARISON_WINDOW_MS : null;
  }
  return { stores, pairUntil: pairUntil >= now ? pairUntil : null, otherStoreDeadline };
}

export function comparisonStores(product, raw, now = Date.now()) {
  return comparisonWindow(product, raw, now).stores;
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

function recheckObservations(product, raw, now) {
  if (!canRecheck(product) || raw?.productId !== product.id || raw.productSlug !== product.slug || !raw.sources) return [];
  const { sources } = preparePriceSnapshot(product, raw, now);
  const shilla = sources.shilla;
  if (shilla?.status === "disabled_by_policy" || ["sold_out", "stock_unverified", "cookie_or_login_required",
    "robots_or_terms_restricted", "retailer_rate_limit", "HTTP 401", "HTTP 429"].includes(shilla?.error)) return [];
  return storeObservations(sources, now);
}

// Allow one daily cycle plus the 12h gap to the evening recovery. This is
// only a scheduling horizon, never an extension of the observation window.
export function morningPlan(products, queue, snapshotFor, now = Date.now()) {
  const deadlines = [];
  const pairs = [];
  for (const product of products) {
    const rows = recheckObservations(product, snapshotFor(product.id), now);
    if (rows.some(row => row.store !== "shilla" && Date.parse(row.time) <= now &&
        now - Date.parse(row.time) <= COMPARISON_WINDOW_MS)) pairs.push(product.slug);
    const last = rows[0];
    if (!last?.automated || !["shilla", "shinsegae"].includes(last.store)) continue;
    const expires = Date.parse(last.time) + RECENT_OBSERVATION_MS;
    if (expires >= now && expires <= now + 1.5 * DAY) deadlines.push([product.slug, expires]);
  }
  const due = new Map(deadlines.sort((a, b) => a[1] - b[1]));
  // Keep the existing 24h and expired groups first. Protect upcoming
  // searches before filling the remaining search slots with other models.
  const rank = row => isUrgent(row) ? 0 : due.has(row.product.slug) ? 1 : 2;
  const priority = prioritizedDemand(queue).sort((a, b) => rank(a) - rank(b) ||
    (rank(a) === 1 ? a.expires - b.expires : 0)).slice(0, 30);
  const targets = buildMorningTargets(products, priority, pairs, due);
  return { targets, priority, due };
}

export function morningTargets(products, queue, snapshotFor = () => null, now = Date.now()) {
  return morningPlan(products, queue, snapshotFor, now).targets;
}

// Fixed comparisons still run once even if they also appear in demand.
function buildMorningTargets(products, priority, pairs, due) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const detail = priority.find(row => shillaCollectionDetail(row.product.id));
  const slugs = new Set([
    ...priority.filter(isUrgent).map(row => row.product.slug),
    "ballantines-21-700ml", "johnnie-walker-blue-label-750ml",
    ...(detail ? [detail.product.slug] : []),
    "kiehls-ultra-facial-cream-125ml", "diptyque-do-son-edp-75ml",
    "diptyque-do-son-edt-50ml", "diptyque-do-son-edt-100ml", "citizen-tsuyosa-nj015",
    ...pairs,
  ]);
  const remaining = priority.map(row => row.product.slug);
  const guaranteed = new Set([...slugs, ...remaining].filter(slug => catalog.has(slug)));
  let spare = REQUIRED_TOTAL - guaranteed.size;
  for (const slug of due.keys()) {
    if (guaranteed.has(slug) || spare > 0) {
      if (!guaranteed.has(slug)) spare--;
      slugs.add(slug);
    }
  }
  for (const slug of remaining) slugs.add(slug);
  return [...slugs].map(slug => catalog.get(slug)).filter(Boolean);
}

export function eveningTargets(products, priority, urgentOnly = false) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const preferred = urgentOnly ? priority.filter(isUrgent) : priority;
  const slugs = new Set(preferred.map(row => row.product.slug));
  if (!urgentOnly) for (const slug of catalog.keys()) slugs.add(slug);
  return [...slugs].map(slug => catalog.get(slug)).filter(Boolean);
}
