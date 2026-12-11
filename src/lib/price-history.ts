import { findKnownProduct } from "./catalog-query";
import { summarizeHistory, verifiedHistoryPoint } from "./history-points";
import { getDeployStore, getStore } from "@netlify/blobs";
import type {
  DutyFreeSearchResult,
  SearchHistoryPoint,
  SearchHistorySummary,
} from "@/lib/search-types";
import { createEmptyHistorySummary } from "@/lib/search-types";

const HISTORY_STORE_NAME = "dfmoa-history";
const MAX_HISTORY_POINTS = 180;

type HistorySubject = {
  type: "product" | "query";
  key: string;
  label: string;
};

type QueryHistoryRecord = {
  subject?: HistorySubject;
  query: string;
  points: SearchHistoryPoint[];
};

type NetlifyContextShape = {
  Netlify?: {
    context?: {
      deploy?: {
        context?: string;
      };
    };
  };
};

function normalizeQueryKey(query: string) {
  return query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣぁ-んァ-ン一-龥\s-]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim()
    .slice(0, 160);
}

function normalizeSubjectKey(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣぁ-んァ-ン一-龥-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 160);
}

function getHistorySubject(
  result: DutyFreeSearchResult,
  subject?: Partial<HistorySubject>
): HistorySubject {
  if (subject?.type === "product" && subject.key) {
    return {
      type: "product",
      key: normalizeSubjectKey(subject.key) || normalizeQueryKey(result.query) || "empty",
      label: subject.label?.trim() || result.query,
    };
  }

  return {
    type: "query",
    key: normalizeQueryKey(result.query) || "empty",
    label: result.query,
  };
}

function getHistoryKey(subject: HistorySubject) {
  // Older search records mixed conditional and guest prices in the same trend.
  return `guest-prices/${subject.type}/${subject.key}`;
}

function getHistoryStore() {
  const deployContext = (globalThis as typeof globalThis & NetlifyContextShape).Netlify?.context?.deploy?.context;

  if (deployContext === "production") {
    return getStore(HISTORY_STORE_NAME, { consistency: "strong" });
  }

  return getDeployStore({
    name: HISTORY_STORE_NAME,
    consistency: "strong",
  });
}

function buildHistoryPoint(result: DutyFreeSearchResult): SearchHistoryPoint {
  return {
    searchedAt: result.searchedAt,
    bestKrwPrice: result.offers[0]?.krwPrice ?? null,
    bestStoreId: result.offers[0]?.storeId ?? null,
    offers: result.offers.map((offer) => ({
      id: offer.id,
      priceEvidenceUrl: offer.priceEvidenceUrl,
      manufacturerRef: offer.manufacturerRef,
      storeId: offer.storeId,
      krwPrice: offer.krwPrice,
      usdPrice: offer.usdPrice,
      title: offer.title,
      brand: offer.brand,
      sourceUrl: offer.sourceUrl,
      discountRate: offer.discountRate,
      matchScore: offer.matchScore,
    })),
  };
}

function isSamePoint(left: SearchHistoryPoint | undefined, right: SearchHistoryPoint) {
  if (!left) {
    return false;
  }

  if (left.bestKrwPrice !== right.bestKrwPrice || left.bestStoreId !== right.bestStoreId) {
    return false;
  }

  if (left.offers.length !== right.offers.length) {
    return false;
  }

  return left.offers.every((offer, index) => {
    const other = right.offers[index];
    return (
      offer.storeId === other?.storeId &&
      offer.id === other?.id &&
      offer.title === other?.title &&
      offer.krwPrice === other?.krwPrice &&
      offer.usdPrice === other?.usdPrice &&
      offer.sourceUrl === other?.sourceUrl
    );
  });
}

export async function recordPriceHistory(
  result: DutyFreeSearchResult,
  options: {
    subject?: Partial<HistorySubject>;
  } = {}
): Promise<SearchHistorySummary> {
  if (!result.query.trim()) {
    return createEmptyHistorySummary();
  }

  const subject = getHistorySubject(result, options.subject);
  const product = findKnownProduct(result.query);
  if (!product) return summarizeHistory([], subject);
  if (subject.type === "product" && product.id !== subject.key && product.slug !== subject.key) {
    return summarizeHistory([], subject);
  }

  const store = getHistoryStore();
  const key = getHistoryKey(subject);
  const nextPoint = verifiedHistoryPoint(product, buildHistoryPoint(result));
  for (let attempt = 0; attempt < 3; attempt++) {
    const entry = await store.getWithMetadata(key, { type: "json" });
    if (entry && !entry.etag) throw new Error("Missing price history revision");
    const existing = entry?.data as QueryHistoryRecord | undefined;
    // Historical rows retain the source title and brand. Recheck both and rebuild the minimum.
    const points = (existing?.points ?? []).flatMap(point => verifiedHistoryPoint(product, point) ?? []);
    if (!nextPoint || isSamePoint(points.at(-1), nextPoint)) return summarizeHistory(points, subject);

    const nextPoints = [...points, nextPoint].sort((a, b) => a.searchedAt.localeCompare(b.searchedAt)).slice(-MAX_HISTORY_POINTS);
    const written = await store.setJSON(key, { subject, query: result.query, points: nextPoints },
      entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true });
    if (written.modified) return summarizeHistory(nextPoints, subject);
  }
  throw new Error("Concurrent price history update");
}
