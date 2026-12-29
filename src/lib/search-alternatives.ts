import type { BoardRow } from "./compare-board";
import { sharedProductGroup } from "./product-groups";
import type { Product } from "./site-data";
import type { LiveOffer } from "./search-types";
import type { SearchObservation } from "./search-observations";
import { observationState } from "./observation-policy.mjs";

// A category is a browsing destination, not a claim that its products are substitutes.
export function unpricedCatalogLink(source: Product, catalog: Product[], hasChoices: boolean) {
  if (hasChoices || source.id === "p9") return;
  const items = catalog.filter(item => item.categorySlug === source.categorySlug);
  if (!items.some(item => item.id !== source.id)) return;
  return { href: `/category/${source.categorySlug}?sort=recent`, count: items.length };
}

// A live offer takes priority over the last verified guest price. Never promote
// an unavailable variant, a conditional amount or a historical price to the heading.
export function searchHeadlinePrice(offers: LiveOffer[], records: SearchObservation[], now: number) {
  const valid = (amount: number, at?: string) => Number.isSafeInteger(amount) && amount > 0 &&
    observationState(at, now) === "recent";
  const live = offers.find(item => item.status !== "soldout" && valid(item.krwPrice, item.observedAt)
    && !(item.matchScore > 0 && item.matchScore < 13));
  if (live) return { storeId: live.storeId, priceKrw: live.krwPrice, observedAt: live.observedAt! };
  return records.filter(row => valid(row.priceKrw, row.observedAt) && row.offer?.status !== "soldout" &&
    !offers.some(item => item.storeId === row.storeId && item.status === "soldout"))
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
}

// A guide to an unconfirmed size is never a priced choice, even if another concentration has that size.
export function searchChoiceRow(product: Product, rows: BoardRow[]) {
  if (product.id === "p9") return;
  return rows.find(row => row.id === product.id && row.slug === product.slug &&
    row.category === product.categorySlug && row.volume === product.volume);
}

export function strengthChoiceQuote(product: Product, rows: BoardRow[]) {
  return product.categorySlug === "perfume" ? searchChoiceRow(product, rows)?.quotes[0] : undefined;
}

// Keep different uses (e.g. cognac and whisky) separate even when the bottle size matches.
export function alternativeCandidates(source: Product, catalog: Product[], linked: Set<string>) {
  if (source.id === "p9") return []; // Unconfirmed Do Son size has its own concentration picker.
  return catalog.filter(other => {
    if (other.categorySlug !== source.categorySlug || other.id === source.id || other.id === "p9" || linked.has(other.id)) return false;
    if (source.categorySlug === "perfume") return /^\d+(\.\d+)?ml$/i.test(source.volume) && source.volume === other.volume;
    return Boolean(sharedProductGroup(source, other));
  });
}

// Only use the board's validated, unexpired quotes. Two feeds may refresh at different times.
export function pricedAlternatives(source: Product, candidates: Product[], rows: BoardRow[]) {
  const priced = new Map(rows.map(row => [row.id, row]));
  if (priced.has(source.id)) return [];
  return candidates.flatMap(product => {
    const row = priced.get(product.id);
    if (!row || row.slug !== product.slug || !row.quotes.length) return [];
    return [{ product, quote: row.quotes[0], image: row.image }];
  }).sort((a, b) =>
    Number(b.product.volume === source.volume) - Number(a.product.volume === source.volume)
    || Date.parse(b.quote.observedAt) - Date.parse(a.quote.observedAt)
  ).slice(0, 2);
}
