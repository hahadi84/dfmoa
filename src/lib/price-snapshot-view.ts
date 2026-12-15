import { buildPriceRangeSummary } from "./price-display";
import { recentOffers } from "./recent-offers";
import { pilotBottle } from "./whisky-pilot.mjs";
import { offerPickupAirports } from "./single-bottle-products";
import { buildOfficialSearchUrl } from "@/lib/source-policy";
import { formatKrw, formatUsd, getStoreById, stores, type Product, type StoreId } from "@/lib/site-data";
import { createEmptyHistorySummary } from "@/lib/search-types";
import { observationState, formatObservationTime } from './observation-policy.mjs';
import type {
  LiveOffer,
  SearchApiResponse,
  SourceHealth,
  SourceHealthErrorReason,
  StoreSearchStatus,
} from "@/lib/search-types";
import type { ProductPriceSnapshot, SnapshotSourceRecord } from "@/lib/price-snapshot-types";

const IMAGE_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
const FAILURE_MESSAGE = "가격 확인 준비 중 — 원본 면세점 확인";
export function formatSnapshotTimestamp(value?: string | null) {
  if (!value) {
    return "";
  }

  return formatObservationTime(value);
}

function parseSnapshotDate(value?: string | null) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isSnapshotStale(value?: string | null) {
  return observationState(value) !== 'recent';
}

export function isSnapshotImageFresh(value?: string | null) {
  const parsed = parseSnapshotDate(value);

  if (!parsed) {
    return false;
  }

  return Date.now() - parsed.getTime() <= IMAGE_FRESH_MS;
}

function getSourceEntries(snapshot?: ProductPriceSnapshot | null) {
  return Object.entries(snapshot?.sources ?? {}).filter(([, source]) => source?.items?.length);
}

export function getSnapshotBestItem(snapshot?: ProductPriceSnapshot | null) {
  const now = Date.now();
  const observations = getSourceEntries(snapshot)
    .flatMap(([sourceId, source]) =>
      source.items.map((item) => ({
        sourceId: sourceId as StoreId,
        source,
        item,
        observedAt: item.fetchedAt ?? (source.status === "ok" ? source.fetchedAt : null),
      }))
    )
    .filter(({ item, observedAt }) => Number(item.priceKrw) > 0 && observationState(observedAt, now) !== 'unknown');
  const recent = observations.filter(row => observationState(row.observedAt, now) === "recent");
  return (recent.length ? recent : observations)
    .sort((left, right) => (left.item.priceKrw ?? Number.MAX_SAFE_INTEGER) - (right.item.priceKrw ?? Number.MAX_SAFE_INTEGER))[0];
}

function buildOffer(sourceId: StoreId, source: SnapshotSourceRecord, product: Product, index: number): LiveOffer | null {
  const item = source.items[index];
  const store = getStoreById(sourceId);
  const priceUsd = Number(item?.priceUsd ?? 0);
  const priceKrw = Number(item?.priceKrw ?? 0);
  const observedAt = item?.fetchedAt ?? (source.status === "ok" ? source.fetchedAt : null) ?? undefined;
  const updatedAt = formatSnapshotTimestamp(observedAt);

  if (!item || !Number.isFinite(priceKrw) || !(priceKrw > 0) || !store || observationState(observedAt) === "unknown" ||
      (source.status !== "ok" && !(source.status === "error" && source.lastCheckedAt))) {
    return null;
  }

  return {
    id: item.id ?? `${sourceId}-${product.id}-${index + 1}`,
    storeId: sourceId,
    title: item.title,
    brand: item.brand,
    usdPrice: priceUsd,
    regularUsdPrice: item.regularUsdPrice ?? undefined,
    krwPrice: priceKrw,
    conditionalPriceKrw: item.conditionalPriceKrw,
    priceEvidenceUrl: item.priceEvidenceUrl,
    manufacturerRef: item.manufacturerRef,
    discountRate: item.discountRate ?? undefined,
    imageUrl: item.imageUrl ?? undefined,
    status: "check",
    pickupAirports: offerPickupAirports(store, item.id),
    updatedAt,
    observedAt,
    sourceUrl: item.priceEvidenceUrl || item.url || source.searchUrl || buildOfficialSearchUrl(sourceId, product.query) || store.siteUrl,
    searchUrl: source.searchUrl || buildOfficialSearchUrl(sourceId, product.query) || store.siteUrl,
    note: item.observationMethod === "official_page_review" ? "공식 상품 페이지 확인" : pilotBottle(product.id) ? "정기 수집 확인가" : "최근 확인 공개가 기준",
    eventBadges: [],
    matchScore: item.matchScore ?? 99,
  };
}

function normalizeSnapshotErrorReason(error?: string | null): SourceHealthErrorReason | undefined {
  switch (error) {
    case "robots_or_terms_restricted":
    case "disabled_by_policy":
      return "robots_or_terms_restricted";
    case "request_failed_406":
      return "cookie_or_login_required";
    case "product_match_failed":
      return "product_match_failed";
    case "low_confidence_match":
      return "low_confidence_match";
    case "network_error":
    case "parse_error":
    case "function_timeout":
    case "cors_or_403":
    case "cookie_or_login_required":
    case "frontend_state_error":
    case "unknown_error":
      return error;
    default:
      return undefined;
  }
}

function getEmptySnapshotStatus(
  store: (typeof stores)[number],
  source: SnapshotSourceRecord | undefined,
  query: string
): StoreSearchStatus {
  const restricted = source?.error === "robots_or_terms_restricted";
  const legacyExcluded = source?.status === "disabled_by_policy" && source.queryAttempted === undefined;
  let state: StoreSearchStatus["state"] = "empty";
  let message = "상품 조회 기록 없음";
  if (restricted || legacyExcluded || source?.queryAttempted === false) {
    state = "blocked";
    message = restricted ? "상품 미조회 · 자동 수집 제한" : "상품 미조회 · 수집 제외 또는 접근 조건 미확인";
  } else if (source?.error === "sold_out") {
    message = "공식몰 확인 당시 일시품절 · 재입고 여부 확인";
  } else if (source?.error === "stock_unverified") {
    message = "판매처에서 재고와 가격을 다시 확인해 주세요.";
  } else if (source?.error === "listing_not_featured") {
    message = "공식 홈페이지에 현재 이 상품이 표시되지 않습니다.";
  } else if (source?.error === "product_match_failed") {
    message = "조회 완료 · 같은 규격의 공개가 미확인";
  } else if (source?.queryAttempted || source?.status === "error") {
    state = "error";
    message = source.httpStatus === 406 || source.httpStatus === 403 || source.error === "cookie_or_login_required"
      ? "조회 시도 · 판매처 접근 제한" : "조회 시도 · 가격 응답 확인 실패";
  }
  return {
    storeId: store.id,
    state,
    message,
    searchUrl: source?.searchUrl || buildOfficialSearchUrl(store.id, query) || store.siteUrl,
    offerCount: 0,
    eventBadges: [],
  };
}

function buildSnapshotSourceHealth(
  status: StoreSearchStatus,
  source: SnapshotSourceRecord | undefined,
  product: Product
): SourceHealth {
  const errorReason = normalizeSnapshotErrorReason(source?.error);
  const retained = source?.status === "error" && source.lastCheckedAt && source.items.length > 0;
  const healthStatus: SourceHealth["status"] =
    retained ? "degraded" : status.offerCount > 0 ? "ok" : status.state === "blocked" ? "blocked" : status.state === "error" ? "error" : "degraded";

  return {
    sourceId: status.storeId,
    productId: product.id,
    lastAttemptedAt: source?.queryAttempted === false || source?.status === "disabled_by_policy" && !source.queryAttempted
      ? "" : formatSnapshotTimestamp(source?.lastCheckedAt ?? source?.fetchedAt),
    lastSuccessAt: status.offerCount > 0 || retained ? formatSnapshotTimestamp(source?.fetchedAt) : null,
    status: healthStatus,
    errorReason:
      status.offerCount > 0 && !retained
        ? undefined
        : errorReason ?? (status.state === "empty" ? "product_match_failed" : status.state === "blocked" ? "robots_or_terms_restricted" : "unknown_error"),
    note: retained ? "최근 조회 실패 · 마지막으로 확인한 공개가 기록 보관" : status.offerCount > 0 ? "최근 확인 공개가 기준" : status.message,
  };
}

export function buildSearchResultFromSnapshot(product: Product, snapshot?: ProductPriceSnapshot | null): SearchApiResponse {
  const sourceEntries = getSourceEntries(snapshot);
  const observed = sourceEntries
    .flatMap(([sourceId, source]) => source.items.map((_, index) => buildOffer(sourceId as StoreId, source, product, index)))
    .filter((offer): offer is LiveOffer => Boolean(offer))
    .sort((left, right) => left.krwPrice - right.krwPrice);
  const now = Date.now();
  const offers = recentOffers(product.id, observed, now);
  const historicalOffers = !pilotBottle(product.id)
    ? observed.filter(offer => observationState(offer.observedAt, now) === "historical") : [];
  const firstFetchedAt = offers[0]?.updatedAt || formatSnapshotTimestamp(snapshot?.fetchedAt) || "";
  const statuses: StoreSearchStatus[] = stores.map((store) => {
    const source = snapshot?.sources?.[store.id];
    const offerCount = offers.filter(offer => offer.storeId === store.id).length;

    if (offerCount > 0) {
      return {
        storeId: store.id,
        state: "live",
        message: source?.error === "listing_not_featured" ? "홈페이지 미노출 · 이전 확인가 표시" : source?.status === "error" ? "최근 조회 실패 · 이전 확인가 표시" : `${store.shortName} 최근 확인 공개가 ${offerCount}건`,
        searchUrl: source?.searchUrl || buildOfficialSearchUrl(store.id, product.query) || store.siteUrl,
        offerCount,
        eventBadges: [],
      };
    }

    const status = getEmptySnapshotStatus(store, source, product.query);
    if (observed.some(offer => offer.storeId === store.id)) {
      return { ...status, state: "empty", message: "비교 기간에 해당하는 공개가가 없습니다." };
    }
    return status;
  });
  const sourceHealth: SourceHealth[] = statuses.map((status) =>
    buildSnapshotSourceHealth(status, snapshot?.sources?.[status.storeId], product)
  );

  return {
    query: product.query,
    offers,
    ...(historicalOffers.length ? { historicalOffers } : {}),
    relatedOffers: [],
    statuses,
    sourceHealth,
    searchedAt: firstFetchedAt || "최근 확인 시각 없음",
    summary: buildPriceRangeSummary(offers),
    history: createEmptyHistorySummary(),
  };
}

export function getSnapshotPriceLine(snapshot?: ProductPriceSnapshot | null) {
  const best = getSnapshotBestItem(snapshot);

  if (!best) {
    return {
      text: FAILURE_MESSAGE,
      observedAt: null,
      imageUrl: null,
    };
  }

  const store = getStoreById(best.sourceId);
  const timestamp = formatSnapshotTimestamp(best.observedAt);
  const priceText = best.item.priceKrw ? formatKrw(best.item.priceKrw) : formatUsd(best.item.priceUsd ?? 0);

  return {
    text: `${store?.shortName ?? best.sourceId} ${priceText} · ${timestamp} KST 관측`,
    observedAt: best.observedAt ?? null,
    imageUrl: best.item.imageUrl ?? null,
  };
}

export { FAILURE_MESSAGE };
