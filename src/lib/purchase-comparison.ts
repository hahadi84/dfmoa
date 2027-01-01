import type { LiveOffer, SearchHistorySummary } from "./search-types";
import type { StoreId } from "./site-data";
import { COMPARISON_WINDOW_MS, RECENT_OBSERVATION_MS, formatObservationTime } from "./observation-policy.mjs";

export const checkoutStores: StoreId[] = ["lotte", "shilla", "shinsegae", "hyundai"];
export type PublicQuote = Pick<LiveOffer, "storeId" | "krwPrice" | "observedAt">;
export function validAmount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= 9_999_999_999;
}

// Input is already matched and approved by the product / comparison API.
// Multiple options at the same store cannot be copied into a single store field.
export function comparableQuotes<T extends PublicQuote>(rows: readonly T[], now: number): T[] {
  const live = rows.filter(q => {
    const age = now - Date.parse(q.observedAt ?? "");
    return checkoutStores.includes(q.storeId) && validAmount(q.krwPrice) && age >= 0 && age <= RECENT_OBSERVATION_MS;
  });
  const newest = Math.max(...live.map(q => Date.parse(q.observedAt!)));
  const group = live.filter(q => newest - Date.parse(q.observedAt!) <= COMPARISON_WINDOW_MS);
  return group.filter(q => group.filter(r => r.storeId === q.storeId).length === 1)
    .sort((a,b) => a.krwPrice - b.krwPrice);
}

export type CheckoutEntry = { value: string; estimate?: boolean; basis?: string };
export function quoteKey(q: LiveOffer) {
  return JSON.stringify([q.storeId, q.id, q.manufacturerRef, q.observedAt, q.krwPrice, q.usdPrice]);
}
export function linkedEntries(entries: CheckoutEntry[], quotes: LiveOffer[]) {
  return entries.map((entry,i) => entry.basis && !quotes.some(q =>
    q.storeId === checkoutStores[i] && entry.basis === quoteKey(q)) ? {value:""} : entry);
}
export function fillPublic(entries: CheckoutEntry[], quotes: LiveOffer[]) {
  return entries.map((entry, i) => {
    const q = quotes.find(x => x.storeId === checkoutStores[i]);
    return q && !entry.value.trim() ? {value:q.krwPrice.toLocaleString("ko-KR"),basis:quoteKey(q)} : entry;
  });
}

export function previousPrice(slug: string, q: LiveOffer, history: SearchHistorySummary | undefined, now: number) {
  if (!q.id || !q.observedAt || history?.subject?.type !== "product" || history.subject.key !== slug) return;
  const day = formatObservationTime(q.observedAt).slice(0,10);
  // Never substitute the best offer of a different shop or another option of this model.
  const prior = history.points.filter(p => p.searchedAt.slice(0,10) < day &&
    Date.parse(p.searchedAt.replace(" ","T") + ":00+09:00") >= now - 90 * 86400000)
    .sort((a,b) => b.searchedAt.localeCompare(a.searchedAt));
  for (const p of prior) {
    const matches = p.offers.filter(o => o.storeId === q.storeId && o.id === q.id &&
      (o.manufacturerRef || "") === (q.manufacturerRef || "") && validAmount(o.krwPrice));
    if (matches.length > 1) return;
    if (matches.length === 1) {
      const before = matches[0];
      const usdKnown = Number.isFinite(q.usdPrice) && q.usdPrice > 0 &&
        Number.isFinite(before.usdPrice) && Number(before.usdPrice) > 0;
      return { date: p.searchedAt, before, krwChange:q.krwPrice - before.krwPrice,
        usdChange:usdKnown ? Math.round((q.usdPrice - before.usdPrice!) * 100) / 100 : null };
    }
  }
}
