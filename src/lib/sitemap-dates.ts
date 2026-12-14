import type { ProductPriceSnapshot } from "./price-snapshot-types";

export function latest(dates: (string | null | undefined)[]) {
  return dates.reduce<string>((best, date) => {
    if (!date || !Number.isFinite(Date.parse(date))) return best;
    return !best || Date.parse(date) > Date.parse(best) ? date : best;
  }, "");
}

// Input has already passed filterVerifiedSnapshot. A failed retry must not
// re-date a retained item. Match the observation fallback used in buildOffer.
export function lastPriceObservation(snapshot?: ProductPriceSnapshot | null, now = Date.now()) {
  return latest(Object.values(snapshot?.sources ?? {}).flatMap(source => {
    if (source.status !== "ok" && !(source.status === "error" && source.lastCheckedAt)) return [];
    return source.items.map(item => {
      const stamp = item.fetchedAt ?? (source.status === "ok" ? source.fetchedAt : null);
      return stamp && Number.isFinite(item.priceKrw) && Number(item.priceKrw) > 0 && Date.parse(stamp) <= now
        ? stamp : null;
    });
  }));
}
