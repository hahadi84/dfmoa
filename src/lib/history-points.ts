import type { Product, StoreId } from "./site-data";
import type { SearchHistoryPoint, SearchHistorySummary, StoreTrendSummary } from "./search-types";
import { createEmptyHistorySummary } from "./search-types";
import { formatObservationTime } from "./observation-policy.mjs";
import { hasPublicPriceEvidence, isVerifiedProductOffer } from "./product-offer-validation.mjs";

export function verifiedHistoryPoint(product: Product, point: SearchHistoryPoint): SearchHistoryPoint | undefined {
  const offers = point.offers.filter(offer =>
    Number.isFinite(offer.krwPrice) && offer.krwPrice > 0 && isVerifiedProductOffer(product, offer) &&
    hasPublicPriceEvidence(product.id, offer.storeId, offer)
  ).sort((a, b) => a.krwPrice - b.krwPrice);
  if (!offers.length) return;
  return { ...point, offers, bestKrwPrice: offers[0].krwPrice, bestStoreId: offers[0].storeId };
}

type ScheduledObservation = {
  fetchedAt: string;
  priceKrw: number;
  priceUsd?: number | null;
  priceBasis?: string;
  itemId?: string;
  priceEvidenceUrl?: string;
  manufacturerRef?: string;
  brand?: string;
  title?: string;
  sourceUrl?: string;
};

export type ScheduledHistoryRecord = {
  productId?: string;
  observations?: Partial<Record<StoreId, ScheduledObservation | null>>;
};

export function scheduledHistoryPoints(product: Product, records: ScheduledHistoryRecord[], now = Date.now()) {
  // Keep the original retailer observation time when a collection is retried or reused.
  const byMinute = new Map<string, SearchHistoryPoint>();
  const cutoff = now - 90 * 86400000;
  for (const record of records) {
    if (record.productId !== product.id) continue;
    for (const storeId of ["shilla", "shinsegae", "lotte", "hyundai"] as const) {
      const row = record.observations?.[storeId];
      if (!row || row.priceBasis !== "guest" || !row.brand || !row.title) continue;
      const time = Date.parse(row.fetchedAt);
      if (!Number.isFinite(time) || time < cutoff || time > now + 60000) continue;
      const searchedAt = formatObservationTime(row.fetchedAt);
      const point: SearchHistoryPoint = byMinute.get(searchedAt) ?? { searchedAt, offers: [], bestKrwPrice: null, bestStoreId: null };
      const offer = { id: row.itemId, storeId, krwPrice: row.priceKrw, usdPrice: row.priceUsd ?? null,
        title: row.title, brand: row.brand, sourceUrl: row.sourceUrl, priceEvidenceUrl: row.priceEvidenceUrl,
        manufacturerRef: row.manufacturerRef };
      if (!point.offers.some(other => other.storeId === storeId && other.id === offer.id && other.krwPrice === offer.krwPrice)) {
        point.offers.push(offer);
      }
      byMinute.set(searchedAt, point);
    }
  }
  return [...byMinute.values()].flatMap(point => verifiedHistoryPoint(product, point) ?? [])
    .sort((a, b) => a.searchedAt.localeCompare(b.searchedAt));
}

function getStoreTrend(points: SearchHistoryPoint[], storeId: StoreId): StoreTrendSummary {
  const history = points
    .map((point) => ({
      searchedAt: point.searchedAt,
      offer: point.offers.find((item) => item.storeId === storeId) ?? null,
    }))
    .filter((item): item is { searchedAt: string; offer: NonNullable<typeof item.offer> } => Boolean(item.offer));

  const prices = history.map((item) => item.offer.krwPrice);
  const current = history.at(-1)?.offer.krwPrice ?? null;
  const previous = history.length > 1 ? history.at(-2)?.offer.krwPrice ?? null : null;
  const change = current !== null && previous !== null ? current - previous : null;

  let changeDirection: StoreTrendSummary["changeDirection"] = "new";

  if (change === null) {
    changeDirection = "new";
  } else if (change === 0) {
    changeDirection = "flat";
  } else if (change > 0) {
    changeDirection = "up";
  } else {
    changeDirection = "down";
  }

  return {
    storeId,
    currentKrwPrice: current,
    previousKrwPrice: previous,
    lowestKrwPrice: prices.length ? Math.min(...prices) : null,
    highestKrwPrice: prices.length ? Math.max(...prices) : null,
    changeKrwPrice: change,
    changeDirection,
    observations: history.length,
    points: history.map((item) => ({
      searchedAt: item.searchedAt,
      krwPrice: item.offer.krwPrice,
      usdPrice: item.offer.usdPrice,
    })),
  };
}

export function summarizeHistory(points: SearchHistoryPoint[], subject: NonNullable<SearchHistorySummary["subject"]>): SearchHistorySummary {
  if (!points.length) {
    return {
      ...createEmptyHistorySummary(),
      subject,
    };
  }

  const storeIds = new Set<StoreId>();

  for (const point of points) {
    for (const offer of point.offers) {
      storeIds.add(offer.storeId);
    }
  }

  const storeTrends = Array.from(storeIds)
    .map((storeId) => getStoreTrend(points, storeId))
    .sort((left, right) => {
      if (left.currentKrwPrice === null) {
        return 1;
      }

      if (right.currentKrwPrice === null) {
        return -1;
      }

      return left.currentKrwPrice - right.currentKrwPrice;
    });

  return {
    subject,
    points,
    storeTrends,
    lastRecordedAt: points.at(-1)?.searchedAt ?? null,
  };
}
