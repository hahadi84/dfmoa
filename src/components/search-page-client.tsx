"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { FavoriteButton } from "@/components/product-actions";
import { ProductImageFallback, SafeProductImage } from "@/components/product-image";
import { BenefitApplicationPanel } from "@/components/benefit-application-panel";
import { DomesticPricePanel } from "@/components/domestic-price-panel";
import Link from "@/components/app-link";
import { OfferTable } from "@/components/offer-table";
import { RelatedOfferList } from "@/components/related-offer-list";
import { selectCollectedPrices, usesCollectedComparison } from "@/lib/price-display";
import { pilotBottle } from "@/lib/whisky-pilot.mjs";
import { useObservationClock } from "./use-observation-clock";
import { HistoricalCollectedPrices, PriceRangeSummary } from "@/components/price-range-summary";
import { PriceLoadingCard } from "@/components/price-loading-card";
import { SearchForm } from "@/components/search-form";
import { AdBanner } from "@/components/ad-banner";
import { hasSearchAdContent } from "@/lib/adsense-policy.mjs";
import { OfficialSourceLinks, SourcePriceStatusPanel } from "@/components/source-price-panel";
import { StoreStatusList } from "@/components/store-status-list";
import { buildDomesticPriceApiPath, buildSearchApiPath } from "@/lib/search-api-url";
import type { DomesticPriceResult } from "@/lib/domestic-price-types";
import { featureSearches, formatKrw, getProductsByCategory, getStoreById, stores, type Product } from "@/lib/site-data";
import { alternativeCandidates, pricedAlternatives } from "@/lib/search-alternatives";
import { useComparisonPrices } from "./use-comparison-prices";
import related from "./related-products.module.css";
import { getSearchSuggestions } from "@/lib/search-suggestions";
import { findKnownProduct, searchProducts } from "@/lib/catalog-query";
import { collectionRequestQuery, findOtherSpecs, findStrengthChoices } from "@/lib/catalog-variants";
import { VariantRequestButton } from "./variant-request-button";
import { brandLandings } from "@/lib/seo-content";
import { recordBrowserSearchDemand } from "@/lib/record-search-demand";
import {
  buildOfficialSearchUrl,
  buildSourcePrices,
  getAggregatePriceCopy,
  getAggregatePriceStatus,
  getComparableSourcePrices,
  getPriceStatusLabel,
  getPriceStatusTone,
} from "@/lib/source-policy";
import type { SearchApiResponse } from "@/lib/search-types";

import { formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import { soldOutChecks } from "@/lib/store-checks.mjs";
import { getSearchObservations, type SearchObservation } from "@/lib/search-observations";
import { useCollectedPrices } from "./use-collected-prices";
import { LivePriceUpdates } from "./live-price-updates";

function getSearchErrorMessage() {
  if (typeof window !== "undefined" && window.location.hostname === "localhost") {
    return "로컬에서는 netlify dev 기준으로 확인해 주세요.";
  }

  return "가격 정보를 불러오지 못했습니다.";
}

function searchKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

function openProduct(product: Pick<Product, "id" | "slug">, placement: string) {
  trackEvent("shopping_product_open", {
    language: "ko", source_page: "search", placement, product_id: product.id, product_slug: product.slug,
  });
}

function PricedAlternatives({ source, candidates, now }: { source: Product; candidates: Product[]; now: number }) {
  const { rows, failed } = useComparisonPrices({ asOf: now, demandAt: null, rows: [] });
  const items = pricedAlternatives(source, candidates, rows);
  if (failed || !items.length) return null;
  return (
    <section className="surface-card" aria-labelledby="priced-alternatives">
      <h2 className="card-title" id="priced-alternatives">가격을 확인한 다른 상품</h2>
      <p className="section-copy">로그인 전 표시가입니다. 확인 시각은 한국 시간 기준입니다.</p>
      {items.map(({ product, quote, image }) => (
        <Link key={product.id} className={related.row} href={`/product/${product.slug}`}
          onClick={() => openProduct(product, "priced_alternative")}>
          <span className={related.thumb} aria-hidden>
            <SafeProductImage src={image ?? undefined} categorySlug={product.categorySlug} alt="" />
          </span>
          <span className={related.name}><strong>{product.query}</strong></span>
          <span className={related.price}>
            <strong>{formatKrw(quote.krwPrice)}</strong>
            <small>{getStoreById(quote.storeId)?.shortName} · <time dateTime={quote.observedAt}>{formatObservationTime(quote.observedAt)}</time> 확인</small>
          </span>
          <ArrowRight aria-hidden size={16} />
        </Link>
      ))}
    </section>
  );
}

function detailAction(product: Product, hasPrice: boolean) {
  if (product.id === "p17") return "100ml 한 병의 가격과 할인 조건 보기";
  if (product.id === "p20") return "125ml 단품과 리필 구별법 보기";
  if (product.id === "p9" || product.id === "p116") return "EDT와 EDP 구별법 및 판매처 보기";
  if (product.id === "p52") return "모델 번호와 다이얼 색상 확인하기";
  return hasPrice ? "가격 기록과 예상 결제액 보기" : "상품 규격과 공식 판매처 보기";
}

export function SearchPageClient({ observations, productImages, modelPhotos, initialTime }: {
  observations: Record<string, SearchObservation[]>;
  productImages: Record<string, string>;
  modelPhotos: Record<string, { image: string; title: string }>;
  initialTime: number;
}) {
  const searchParams = useSearchParams();
  const query = searchParams.get("q")?.trim() ?? "";
  const [state, setState] = useState<{
    query: string;
    done?: boolean;
    result: SearchApiResponse | null;
    error: string | null;
  }>({
    query: "",
    result: null,
    error: null,
  });
  const [domesticState, setDomesticState] = useState<{
    query: string;
    result: DomesticPriceResult | null;
    error: string | null;
  }>({
    query: "",
    result: null,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    if (!query) {
      return;
    }

    const controller = new AbortController();

    fetch(buildSearchApiPath(query) + "&stream=1", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        if (response.headers.get("content-type")?.includes("application/json")) {
          const data: SearchApiResponse = await response.json();
          if (!cancelled) setState({ query, result: data, done: true, error: null });
          return;
        }
        if (!response.body) throw new Error("Missing search response");
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        let done = false;
        while (!done) {
          const chunk = await reader.read();
          if (chunk.done) throw new Error("Incomplete search response");
          buffer += chunk.value;
          let boundary;
          while ((boundary = buffer.indexOf("\n")) !== -1) {
            const frame = JSON.parse(buffer.slice(0, boundary)) as { result: SearchApiResponse; done: boolean };
            buffer = buffer.slice(boundary + 1);
            done = frame.done;
            if (!cancelled) setState({ query, result: frame.result, done, error: null });
          }
        }
      })
      .catch((fetchError: unknown) => {
        if (cancelled || (fetchError instanceof DOMException && fetchError.name === "AbortError")) {
          return;
        }

        startTransition(() => {
          setState(previous => ({
            query,
            done: true,
            result: previous.query === query ? previous.result : null,
            error: getSearchErrorMessage(),
          }));
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (query) recordBrowserSearchDemand(query);
  }, [query]);

  useEffect(() => {
    let cancelled = false;

    if (!query) {
      return;
    }

    const controller = new AbortController();

    const product = findKnownProduct(query);
    fetch(buildDomesticPriceApiPath(product?.query ?? query, { productId: product?.slug }), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        return (await response.json()) as DomesticPriceResult;
      })
      .then((data) => {
        if (cancelled) {
          return;
        }

        startTransition(() => {
          setDomesticState({
            query,
            result: data,
            error: null,
          });
        });
      })
      .catch((fetchError: unknown) => {
        if (cancelled || (fetchError instanceof DOMException && fetchError.name === "AbortError")) {
          return;
        }

        startTransition(() => {
          setDomesticState({
            query,
            result: null,
            error: "국내 판매가를 불러오지 못했습니다.",
          });
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query]);

  const result = state.query === query ? state.result : null;
  const error = state.query === query ? state.error : null;
  const isLoading = Boolean(query) && (state.query !== query || !state.done);
  const domesticResult = domesticState.query === query ? domesticState.result : null;
  const domesticError = domesticState.query === query ? domesticState.error : null;
  const isDomesticLoading = Boolean(query) && domesticState.query !== query;
  const catalogMatch = findKnownProduct(query);
  const pilot = Boolean(pilotBottle(catalogMatch?.id));
  const collectedComparison = usesCollectedComparison(catalogMatch?.id);
  const now = useObservationClock(initialTime, Boolean(query));
  const strengthChoices = catalogMatch ? [] : findStrengthChoices(query);
  const collection = useCollectedPrices(catalogMatch?.id);
  const records = collection?.result
    ? getSearchObservations([...collection.result.offers, ...(collection.result.historicalOffers ?? [])])
    : (catalogMatch && observations[catalogMatch.id]) || [];
  const collectedOffers = collection?.result
    ? [...collection.result.offers, ...(collection.result.historicalOffers ?? [])]
    : records.flatMap(row => row.offer ? [row.offer] : []);
  const liveOffers = strengthChoices.length ? [] : collectedComparison && catalogMatch
    ? selectCollectedPrices(catalogMatch.id, collectedOffers, now)
    : result?.offers ?? [];
  const relatedLiveOffers = strengthChoices.length || (collectedComparison && !pilot) ? [] : result?.relatedOffers ?? [];
  const fallbackStatuses = stores.map((store) => {
    const isIdle = !query;

    return {
      storeId: store.id,
      state: (isIdle || isLoading ? "blocked" : store.supportState === "live" ? "live" : "blocked") as
        | "live"
        | "blocked"
        | "error",
      message: isIdle ? "검색 전" : isLoading ? "가격 확인 중" : store.supportNote,
      searchUrl: buildOfficialSearchUrl(store.id, query) ?? store.siteUrl,
      offerCount: 0,
      eventBadges: [],
    };
  });

  const storeCards = (query ? result?.statuses ?? fallbackStatuses : fallbackStatuses).map((status) => {
    const store = getStoreById(status.storeId);

    return {
      key: status.storeId,
      href: status.searchUrl,
      name: store?.name ?? status.storeId,
      shortName: store?.shortName ?? status.storeId,
      logoUrl: store?.logoUrl,
      accent: store?.accent,
      description: status.message,
      state: status.state,
      count: status.offerCount,
      eventBadges: status.eventBadges,
    };
  });
  const sourcePrices = buildSourcePrices({
    offers: liveOffers,
    statuses: (collectedComparison ? collection?.result?.statuses : result?.statuses) ?? fallbackStatuses,
    now: collectedComparison ? now : undefined,
    query,
  });
  const aggregateStatus = getAggregatePriceStatus(sourcePrices);
  const aggregateCopy = getAggregatePriceCopy(sourcePrices);
  const comparablePrices = getComparableSourcePrices(sourcePrices);
  const collectionPending = Boolean(catalogMatch && !collection);
  const key = searchKey(query);
  const recordedPrices = collectedComparison ? [] : records;
  const showPriceNotice = Boolean(query && !collectionPending && (collectedComparison || (result && !isLoading && !error))
    && !comparablePrices.length && !recordedPrices.length);
  const suggestedProducts = query && !catalogMatch
    ? getSearchSuggestions(query).filter(item => item.type === "product").slice(0, 3)
    : [];
  const relatedProducts = query && !strengthChoices.length && !suggestedProducts.length
    ? searchProducts(query).filter(({ product }) => product.id !== catalogMatch?.id).slice(0, 3)
    : [];
  const primary = liveOffers[0];
  const productImageUrl = catalogMatch
    ? collection?.result?.productImageUrl ?? productImages[catalogMatch.id] ?? primary?.imageUrl ?? records[0]?.offer?.imageUrl
    : undefined;
  const example = catalogMatch && !productImageUrl ? modelPhotos[catalogMatch.id] : undefined;
  const recentRecord = recordedPrices.find(row => observationState(row.observedAt, now) === "recent");
  const noRecentPrice = !comparablePrices.length && !recentRecord;
  const unavailableStores = catalogMatch && noRecentPrice ? soldOutChecks(catalogMatch.id, now) : [];
  const statusRows = collectedComparison ? collection?.result?.statuses : result?.statuses;
  const failedLookup = Boolean((collectedComparison ? collection?.unavailable : error)
    || statusRows?.some(row => row.state === "error"));
  const hasHistory = collectedOffers.some(row => observationState(row.observedAt, now) === "historical")
    || recordedPrices.some(row => observationState(row.observedAt, now) === "historical");
  const priceState = strengthChoices.length ? "choose_spec" : !noRecentPrice ? (comparablePrices.length > 1 ? "multiple" : "single")
    : unavailableStores.length ? "sold_out" : hasHistory ? "historical" : failedLookup ? "unavailable" : "unmatched";
  const resolved = Boolean(query && !collectionPending && (strengthChoices.length || collectedComparison || !isLoading));
  const [searchSlot] = useState(() => ({}));
  const showSearchAd = hasSearchAdContent({
    resolved, hasRecentPrice: !noRecentPrice, hasChoices: strengthChoices.length > 0,
    hasError: collectedComparison ? Boolean(collection?.unavailable) : Boolean(error),
  });
  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (reported.current !== query) reported.current = null;
    if (!resolved || reported.current === query) return;
    reported.current = query;
    trackEvent("search_result_view", {
      source_page: "search", product_id: catalogMatch?.id, product_slug: catalogMatch?.slug,
      category: catalogMatch?.categorySlug, price_state: priceState,
      match_type: catalogMatch ? "exact" : strengthChoices.length ? "variant" : "other",
    });
  }, [resolved, query, catalogMatch, priceState, strengthChoices.length]);
  const showSpecOptions = Boolean(query && !collectionPending && !isLoading && noRecentPrice);
  const otherSpecs = showSpecOptions && !strengthChoices.length ? findOtherSpecs(query) : [];
  const alternatives = catalogMatch && showPriceNotice && !collection?.unavailable && !strengthChoices.length
    ? alternativeCandidates(catalogMatch, getProductsByCategory(catalogMatch.categorySlug),
      new Set([...otherSpecs.map(item => item.id), ...relatedProducts.map(({ product }) => product.id)]))
    : [];
  const requestable = showSpecOptions && !catalogMatch && !strengthChoices.length && collectionRequestQuery(query);
  const matchingBrands = showPriceNotice && !catalogMatch && !suggestedProducts.length ? brandLandings.filter(brand =>
    [brand.nameKo, brand.nameEn].some(name => name && key.includes(searchKey(name)))) : [];
  const brand = matchingBrands.length === 1 ? matchingBrands[0] : undefined;

  return (
    <section className="page-section is-tight search-results-page">
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <span>검색</span>
        </div>

        <div className="search-heading">
          <h1 className="page-title">{query ? "가격 비교 결과" : "상품 검색"}</h1>
          <SearchForm defaultValue={query} compact productLinkSource="search" />
        </div>
        {collection?.unavailable && <p role="status">최신 수집본을 불러오지 못했습니다. 저장된 기록의 확인 시각을 확인하세요.</p>}
        {catalogMatch && (
          <div className="search-match">
            <Link href={`/product/${catalogMatch.slug}`} onClick={() => openProduct(catalogMatch, "exact_match")}>
              <SafeProductImage
                key={catalogMatch.id}
                src={productImageUrl ?? example?.image}
                alt={example ? `${example.title} 모델 예시` : ""}
                categorySlug={catalogMatch.categorySlug}
                fallback={example && <ProductImageFallback alt="" categorySlug={catalogMatch.categorySlug} />}
              />
              <span>
                <strong>{catalogMatch.query}</strong>
                {example && <small className="match-model-note">모델 예시 · 색상과 구성은 다를 수 있습니다.</small>}
                {primary && <span className="match-price">
                  {getStoreById(primary.storeId)?.shortName} {primary.conditionalPriceKrw ? "로그인 전" : "확인가"} {formatKrw(primary.krwPrice)}
                  <time dateTime={primary.observedAt}>{primary.updatedAt} KST</time>
                </span>}
                <span>{priceState === "sold_out" ? "품절 기록과 재입고 확인 경로 보기" : detailAction(catalogMatch, !noRecentPrice)} <ArrowRight size={15} aria-hidden /></span>
              </span>
            </Link>
            <FavoriteButton product={catalogMatch} sourcePage="search" />
          </div>
        )}

        {recordedPrices.length > 0 && catalogMatch && (
          <section className="surface-card" aria-label="정기 수집 확인가">
            <h2 className="card-title">정기 수집 확인가</h2>
            <ul className="subgrid">
              {recordedPrices.map(row => (
                <li key={row.storeId} className="list-item">
                  <div className="list-copy">
                    <p><strong>{getStoreById(row.storeId)?.name} {row.conditionalPriceKrw ? "로그인 전 표시가" : ""} · {formatKrw(row.priceKrw)}</strong></p>
                    {row.conditionalPriceKrw && <p>조건부 할인가 {formatKrw(row.conditionalPriceKrw)} · 적용 여부는 로그인 후 확인</p>}
                    <p>{row.title}</p>
                    <p><small>{observationState(row.observedAt, now) === "historical" ? "과거 관측" : "확인 시각"} · <time dateTime={row.observedAt}>{formatObservationTime(row.observedAt)} KST</time></small></p>
                    <a className="text-link" href={row.offer?.sourceUrl ?? buildOfficialSearchUrl(row.storeId, catalogMatch.query) ?? undefined} target="_blank" rel="noreferrer"
                      onClick={() => trackEvent("outbound_click_store", {
                        product_id: catalogMatch.id, product_slug: catalogMatch.slug, store: row.storeId, source_page: "search",
                        page_type: "search", placement: "saved_price", price_krw: row.priceKrw,
                        source_status: observationState(row.observedAt, now),
                        cta_type: !row.offer?.sourceUrl || /\/search(?:[/?]|$)/i.test(row.offer.sourceUrl) ? "official_search" : "official_product",
                      })}>공식몰에서 확인</a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {strengthChoices.length > 0 && <section className="surface-card" aria-label="향수 농도 선택">
          <h2 className="card-title">농도와 용량을 선택하세요</h2>
          <div className="strength-choices">{strengthChoices.map(product => (
            <Link key={product.id} href={`/product/${product.slug}`} onClick={() => openProduct(product, "strength_choice")}>
              <strong>{product.query}</strong>
              <span>{product.id === "p9" ? "EDT 75ml 규격 미확인 · 용량 구별법 보기" : product.displayName}</span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          ))}</div>
        </section>}
        {!strengthChoices.length && suggestedProducts.length > 0 && <section className="surface-card" aria-label="비교할 상품 선택">
          <h2 className="card-title">어떤 상품을 찾으세요?</h2>
          <div className="chip-row">
            {suggestedProducts.map(item =>
              <Link className="chip is-soft" key={item.slug} href={`/product/${item.slug}`}
                onClick={() => item.productId && item.slug && openProduct({ id: item.productId, slug: item.slug }, "suggestion")}>{item.value}</Link>)}
          </div>
        </section>}

        {otherSpecs.length > 0 && <section className="surface-card" aria-label="같은 상품의 다른 규격">
          <h2 className="card-title">같은 상품의 다른 규격</h2>
          <p>규격을 선택하면 해당 상품의 가격을 따로 확인할 수 있습니다.</p>
          <div className="chip-row">{otherSpecs.map(product =>
            <Link className="chip is-soft" key={product.id} href={`/product/${product.slug}`} onClick={() => openProduct(product, "other_spec")}>{product.query}</Link>)}</div>
        </section>}
        {requestable && <section className="surface-card" aria-label="미등록 규격 수집 요청">
          <h2 className="card-title">미등록 규격 수집 요청</h2>
          <p>{query}</p>
          <VariantRequestButton key={query} query={query} />
        </section>}
        {showSearchAd && !liveOffers.length && <AdBanner placement="top" requestScope={searchSlot} />}
        {showPriceNotice && !strengthChoices.length && <section className="surface-card" aria-label="검색 결과 안내">
          <h2 className="card-title">{priceState === "sold_out" ? "공식몰 확인 당시 일시품절"
            : priceState === "historical" ? "이전 확인가만 남아 있습니다"
            : failedLookup ? "일부 면세점에서 가격을 불러오지 못했습니다"
            : catalogMatch ? "같은 규격의 공개가를 확인하지 못했습니다" : "입력한 조건으로 비교할 가격을 찾지 못했습니다"}</h2>
          {priceState === "sold_out" && <p className="section-copy">
            {unavailableStores.map(row => stores.find(s => s.id === row.store)?.shortName + " " +
              formatObservationTime(row.checkedAt).slice(5)).join(" · ")} (한국 시간)
            <br />재고는 달라질 수 있습니다. 아래 공식몰에서 재입고 여부를 확인하세요.
          </p>}
          {catalogMatch?.id === "p20" && <p>125ml 단품은 신라 S0666105, 신세계 S0666100입니다. 리필은 제외합니다.</p>}
          {catalogMatch?.id === "p9" && <p>EDT 75ml는 공식 규격을 확인하지 못했습니다. EDT 50ml·100ml 또는 EDP 75ml인지 확인하세요.</p>}
          {catalogMatch?.id === "p52" && <p>모델 번호 뒷자리와 다이얼 색상이 일치할 때만 비교하세요. 상세에서 모델별 공식 검색을 이용할 수 있습니다.</p>}
          <OfficialSourceLinks query={catalogMatch?.query ?? query} product={catalogMatch} compact />
          {!catalogMatch && !suggestedProducts.length && <div className="chip-row">
            <Link className="text-link" href={brand ? `/brand/${brand.slug}` : "/brand"}>{brand ? `${brand.nameKo} 등록 상품 보기` : "브랜드별 등록 상품 보기"}</Link>
            <Link className="text-link" href="/category">카테고리별 상품 보기</Link>
          </div>}
        </section>}

        {catalogMatch && alternatives.length > 0 && (
          <PricedAlternatives source={catalogMatch} candidates={alternatives} now={now} />
        )}

        <div className="subgrid search-sections">
          {!query ? (
            <article className="surface-card search-state-card">
              <h2 className="card-title" style={{ fontSize: "1.05rem" }}>
                추천 검색어
              </h2>
              <p className="section-copy">
                상품명에 용량이나 연산을 더하면 원하는 규격을 찾기 쉽습니다.
              </p>
              <div className="chip-row" style={{ marginTop: 10 }}>
                {featureSearches.map((searchText) => (
                  <Link key={searchText} className="chip is-soft" href={`/search?q=${encodeURIComponent(searchText)}`}>
                    {searchText}
                  </Link>
                ))}
              </div>
            </article>
          ) : null}

          {query && !collectedComparison && !strengthChoices.length && isLoading && !result ? (
            <PriceLoadingCard
              title="공개가 확인 중"
              description="공식 검색 결과와 원본 링크를 순서대로 확인하고 있습니다."
            />
          ) : null}

          {error && !collectedComparison && !strengthChoices.length ? (
            <article className="surface-card search-state-card">
              <h2 className="card-title" style={{ fontSize: "1.05rem" }}>
                가격 확인 중 문제가 발생했습니다.
              </h2>
              <p className="section-copy">{error} 원본 면세점에서 직접 확인해 주세요.</p>
              <OfficialSourceLinks query={query} product={catalogMatch} />
            </article>
          ) : null}

          {liveOffers.length > 0 ? (
            <article className="surface-card">
              <div className="section-head">
                <div>
                  <h2 className="card-title" style={{ fontSize: "1.1rem" }}>
                    {collectedComparison ? "정기 수집 확인가" : "공식 검색 확인가"}
                  </h2>
                  <p className="section-copy" style={{ marginTop: 6 }}>
                    {collectedComparison && collectionPending ? "저장된 가격을 표시하고 있습니다. 최신 수집본 확인 중입니다." : aggregateCopy.description}
                  </p>
                </div>
                <span className={`status-chip ${getPriceStatusTone(aggregateStatus)}`}>
                  {getPriceStatusLabel(aggregateStatus)}
                </span>
              </div>

              <PriceRangeSummary pilot={collectedComparison} offers={liveOffers} product={catalogMatch} page="search" />
              {showSearchAd && <AdBanner placement="top" requestScope={searchSlot} />}
              {(!isLoading || collectedComparison) && <SourcePriceStatusPanel sourcePrices={sourcePrices} query={query} product={catalogMatch} page="search" showIntro={false} />}
              <BenefitApplicationPanel offers={liveOffers} productSlug={catalogMatch?.slug} productId={catalogMatch?.id} page="search" />
              <OfferTable offers={liveOffers} productImageUrl={collectedComparison ? productImageUrl : undefined} productSlug={catalogMatch?.slug} productId={catalogMatch?.id} page="search" />
            </article>
          ) : null}

          {collectedComparison && !pilot && <HistoricalCollectedPrices offers={collectedOffers} now={now} product={catalogMatch} page="search" />}

          {query && !strengthChoices.length && (result || isLoading) && (
            <details key={`status-${query}`} className="surface-card search-status">
              <summary>면세점별 실시간 조회 상태{isLoading ? " · 확인 중" : ""}</summary>
              {result?.searchedAt && <p className="section-copy">조회 시각 {result.searchedAt}</p>}
              {isLoading && <p role="status">{stores.filter(store => !result?.statuses.some(status => status.storeId === store.id)).map(store => store.name).join(" · ") || "최종 결과"} 확인 중</p>}
              {result && <StoreStatusList items={storeCards} />}
            </details>
          )}

          {pilot && catalogMatch && <LivePriceUpdates productId={catalogMatch.id} productSlug={catalogMatch.slug} page="search" collected={collectedOffers} live={result?.offers ?? []} now={now} />}

          {query && <RelatedOfferList key={query} offers={relatedLiveOffers} />}

          {query && !strengthChoices.length && !isLoading && !error ? (
            <DomesticPricePanel
              domestic={domesticResult}
              dutyFreeLowestOffer={liveOffers[0]}
              error={domesticError}
              isLoading={isDomesticLoading}
              query={query}
            />
          ) : null}

          {relatedProducts.length > 0 ? (
            <article className="surface-card">
              <div className="section-head">
                <div>
                  <h2 className="card-title" style={{ fontSize: "1.05rem" }}>
                    관련 상품
                  </h2>
                </div>
              </div>

              <div className="subgrid">
                {relatedProducts.map(({ product }) => (
                <Link key={product.id} href={`/product/${product.slug}`} className="list-item" onClick={() => openProduct(product, "related")}>
                    <p className="list-copy">
                      <strong>{product.query}</strong>
                      {product.summary}
                    </p>
                  </Link>
                ))}
              </div>
            </article>
          ) : null}
        </div>
      </div>
    </section>
  );
}
