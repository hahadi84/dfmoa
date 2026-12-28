import type { ComparisonItem } from "./comparison-data";
import { COMPARISON_WINDOW_MS, observationState } from "./observation-policy.mjs";

export function quoteRows(items: ComparisonItem[], now: number) {
  return items.flatMap(item => {
    const latest = new Map<string, ComparisonItem["quotes"][number]>();
    for (const quote of item.quotes) {
      if (observationState(quote.observedAt, now) !== "recent" || !Number.isSafeInteger(quote.krwPrice) || quote.krwPrice <= 0) continue;
      const old = latest.get(quote.storeId);
      if (!old || Date.parse(old.observedAt) < Date.parse(quote.observedAt) ||
        (old.observedAt === quote.observedAt && old.krwPrice > quote.krwPrice)) latest.set(quote.storeId, quote);
    }
    const newest = Math.max(...[...latest.values()].map(q => Date.parse(q.observedAt)));
    const quotes = [...latest.values()].filter(q => newest - Date.parse(q.observedAt) <= COMPARISON_WINDOW_MS)
      .sort((a, b) => a.krwPrice - b.krwPrice);
    if (!quotes.length) return [];
    const price = quotes[0].krwPrice;
    const difference = quotes.length > 1 ? quotes[quotes.length - 1].krwPrice - price : null;
    const ml = item.category === "perfume" && /^\d+(\.\d+)?ml$/i.test(item.volume) ? parseFloat(item.volume) : 0;
    return [{ ...item, quotes, price, difference, tenMl: ml > 0 ? Math.round(price * 10 / ml) : null }];
  });
}

export type BoardRow = ReturnType<typeof quoteRows>[number];

export function hasRecentSearches(rows: BoardRow[], demandAt: string | null, now: number) {
  const age = now - Date.parse(demandAt ?? "");
  return age >= 0 && age < 48 * 3600000 && rows.some(row => row.count > 0);
}

// Choose the six products before applying the visitor's display sort.
// A SKU with a current price remains eligible even if it had no searches.
export function homePriceItems(rows: BoardRow[], demandAt: string | null, now: number) {
  const ranked = hasRecentSearches(rows, demandAt, now);
  const ordered = [...rows].sort((a, b) => {
    if (ranked && (a.count || b.count)) return b.count - a.count || a.slug.localeCompare(b.slug);
    return Date.parse(b.quotes[0].observedAt) - Date.parse(a.quotes[0].observedAt)
      || a.slug.localeCompare(b.slug);
  });
  const items = ordered.slice(0, 6);
  return { items, ranked, mixed: ranked && items.some(item => !item.count) };
}

export function filterPriceList(items: BoardRow[], category: string, budget: number, multiple: boolean, order: string) {
  const eligible = items.filter(item => (!category || item.category === category) && (!budget || item.price <= budget));
  const matches = multiple ? eligible.filter(item => item.difference !== null) : eligible;
  matches.sort((a, b) => (order === "popular" ? b.count - a.count : order === "gap"
    ? (b.difference ?? -1) - (a.difference ?? -1) : 0) || a.price - b.price || a.slug.localeCompare(b.slug));
  return { matches, singleStoreCount: multiple && !matches.length ? eligible.length : 0 };
}

export function gapBetween(a?: BoardRow, b?: BoardRow) {
  if (!a || !b || Math.abs(Date.parse(a.quotes[0].observedAt) - Date.parse(b.quotes[0].observedAt)) > COMPARISON_WINDOW_MS) return null;
  return b.price - a.price;
}
