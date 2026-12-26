import type { BoardRow } from "./compare-board";
import { sharedProductGroup } from "./product-groups";
import type { Product } from "./site-data";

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
