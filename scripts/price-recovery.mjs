import { supportsOfferValidation } from "../src/lib/product-offer-validation.mjs";
import { shillaCollectionDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { pilotBottle } from "../src/lib/whisky-pilot.mjs";

// Bound requests when the whole public search route is returning denials.
// A failed search doesn't imply a separate, already configured product page is down.
export function scheduledShilla(fetchPrices) {
  const denials = { search: 0, detail: 0 };
  let paused = false;
  const authRequired = new Set();
  return async function collect(product) {
    const detail = shillaCollectionDetail(product.id);
    const route = detail ? "detail" : "search";
    if (paused || denials[route] >= 3 || authRequired.has(route)) {
      return { store: "shilla", query: product.query, status: "error", items: [],
        searchUrl: detail?.url ??
          "https://www.shilladfs.com/estore/kr/ko/search?text=" + encodeURIComponent(product.query),
        fetchedAt: new Date().toISOString(), queryAttempted: false, attempted_queries: [],
        error: paused ? "retailer_rate_limit" : authRequired.has(route) ? "cookie_or_login_required" : route + "_paused" };
    }
    const result = await fetchPrices(product.query, { product });
    if (result.error === "HTTP 429" || result.error === "retailer_rate_limit") paused = true;
    if (/^(?:HTTP 401|cookie_or_login_required)$/.test(result.error)) authRequired.add(route);
    denials[route] = /^HTTP (403|406)$/.test(result.error) ? denials[route] + 1 : 0;
    return result;
  };
}

const transient = /^(?:HTTP (?:403|406|5\d\d)|request_failed_(?:406|5\d\d)|search_paused|detail_paused|fetch failed|타임아웃|network_error|The operation was aborted due to timeout)$/;

export function canRecheck(product) {
  return supportsOfferValidation(product) && product.id !== "p9"; // EDT 75 ml has no verified reference.
}

// Only revisit an observed failure from the previous collection, not a stock,
// login, robots or variant decision. No retry in the original run.
export function recoveryStores(product, snapshot, now = Date.now()) {
  if (snapshot?.productId !== product.id || snapshot.productSlug !== product.slug ||
      !canRecheck(product)) return [];
  return ["shilla", "shinsegae"].filter(store => {
    const source = snapshot.sources?.[store];
    if (!source || source.status !== "error" || source.store !== store) return false;
    if (!source.queryAttempted && !(store === "shilla" && ["search_paused", "detail_paused"].includes(source.error))) return false;
    const elapsed = now - Date.parse(source.pausedAt ?? source.lastCheckedAt ?? source.fetchedAt);
    if (!(elapsed >= 6 * 3600000 && elapsed < 20 * 3600000)) return false;
    if (store === "shinsegae") {
      if (pilotBottle(product.id)) return source.error === "listing_not_featured" || transient.test(source.error);
      if (!shinsegaeDetail(product.id)) return false;
    }
    return transient.test(source.error);
  });
}
