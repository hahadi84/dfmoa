"use client";

import { startTransition, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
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
import { OfficialSourceLinks, SourcePriceStatusPanel } from "@/components/source-price-panel";
import { StoreStatusList } from "@/components/store-status-list";
import { buildDomesticPriceApiPath, buildSearchApiPath } from "@/lib/search-api-url";
import type { DomesticPriceResult } from "@/lib/domestic-price-types";
import { featureSearches, formatKrw, getStoreById, stores } from "@/lib/site-data";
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

export function SearchPageClient({ observations, initialTime }: { observations: Record<string, SearchObservation[]>; initialTime: number }) {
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
  const now = useObservationClock(initialTime, collectedComparison);
  const strengthChoices = catalogMatch ? [] : findStrengthChoices(query);
  const collection = useCollectedPrices(catalogMatch?.id);
  const records = collection?.result ? getSearchObservations(collection.result.offers) : (catalogMatch && observations[catalogMatch.id]) || [];
  const collectedOffers = collection?.result
    ? [...collection.result.offers, ...(collection.result.historicalOffers ?? [])]
    : records.flatMap(row => row.offer ? [row.offer] : []);
  const liveOffers = strengthChoices.length ? [] : collectedComparison && catalogMatch
    ? selectCollectedPrices(catalogMatch.id, collectedOffers, now)
    : result?.offers ?? [];
  const relatedLiveOffers = strengthChoices.length || (collectedComparison && !pilot) ? [] : result?.relatedOffers ?? [];
  const relatedProducts = query ? searchProducts(query).slice(0, 3) : [];
  const comparableStoreCount = new Set(liveOffers.map((offer) => offer.storeId)).size;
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
  const noRecentPrice = !comparablePrices.length && !recordedPrices.some(row => observationState(row.observedAt) === "recent");
  const showSpecOptions = Boolean(query && !collectionPending && !isLoading && noRecentPrice);
  const otherSpecs = showSpecOptions ? findOtherSpecs(query) : [];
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

        <span className="eyebrow" style={{ marginTop: 20 }}>
          Search
        </span>
        <h1 className="page-title">{query ? `${query} 비교 결과` : "상품 검색"}</h1>
        <p className="page-description">
          최근 확인 가능한 공개가와 공식 면세점 링크를 함께 제공합니다.
        </p>
        {/* Keep the slot mounted across query/loading updates; never refresh it on search. */}
        {query ? <AdBanner placement="top" /> : null}

        <SearchForm defaultValue={query} compact />

        {collection?.unavailable && <p role="status">최신 수집본을 불러오지 못했습니다. 저장된 기록의 확인 시각을 확인하세요.</p>}
        {collectedComparison && !pilot && catalogMatch && liveOffers.length > 0 && (
          <section className="surface-card" aria-label="최근 확인 공개가">
            <h2 className="card-title"><Link href={`/product/${catalogMatch.slug}`}>{catalogMatch.query}</Link></h2>
            <PriceRangeSummary pilot offers={liveOffers} />
          </section>
        )}
        {collectedComparison && !pilot && <HistoricalCollectedPrices offers={collectedOffers} now={now} />}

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
                    <p><small>{observationState(row.observedAt) === "historical" ? "과거 관측" : "확인 시각"} · <time dateTime={row.observedAt}>{formatObservationTime(row.observedAt)} KST</time></small></p>
                    <a className="text-link" href={row.offer?.sourceUrl ?? buildOfficialSearchUrl(row.storeId, catalogMatch.query) ?? undefined} target="_blank" rel="noreferrer">공식몰에서 확인</a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {strengthChoices.length > 0 && <section className="surface-card" aria-label="향수 농도 선택">
          <h2 className="card-title">어떤 농도를 찾으세요?</h2>
          <div className="chip-row">{strengthChoices.map(product =>
            <Link className="chip is-soft" key={product.id} href={`/product/${product.slug}`}>{product.displayName}</Link>)}</div>
        </section>}
        {!strengthChoices.length && suggestedProducts.length > 0 && <section className="surface-card" aria-label="비교할 상품 선택">
          <h2 className="card-title">어떤 상품을 찾으세요?</h2>
          <div className="chip-row">
            {suggestedProducts.map(item =>
              <Link className="chip is-soft" key={item.slug} href={`/product/${item.slug}`}>{item.value}</Link>)}
          </div>
        </section>}

        {otherSpecs.length > 0 && <section className="surface-card" aria-label="같은 상품의 다른 규격">
          <h2 className="card-title">같은 상품의 다른 규격</h2>
          <p>규격을 선택하면 해당 상품의 가격을 따로 확인할 수 있습니다.</p>
          <div className="chip-row">{otherSpecs.map(product =>
            <Link className="chip is-soft" key={product.id} href={`/product/${product.slug}`}>{product.query}</Link>)}</div>
        </section>}
        {requestable && <section className="surface-card" aria-label="미등록 규격 수집 요청">
          <h2 className="card-title">미등록 규격 수집 요청</h2>
          <p>{query}</p>
          <VariantRequestButton key={query} query={query} />
        </section>}
        {showPriceNotice && !strengthChoices.length && <section className="surface-card" aria-label="검색 결과 안내">
          <h2 className="card-title">{collectedComparison ? "최근 수집에서 비교할 공개가를 확인하지 못했습니다" : catalogMatch ? "등록 상품의 공개가를 확인하지 못했습니다" : "입력한 조건으로 비교할 가격을 찾지 못했습니다"}</h2>
          {catalogMatch && <Link className="text-link" href={`/product/${catalogMatch.slug}`}>{catalogMatch.query} 판매처 확인</Link>}
          <OfficialSourceLinks query={catalogMatch?.query ?? query} compact />
          {!catalogMatch && !suggestedProducts.length && <div className="chip-row">
            <Link className="text-link" href={brand ? `/brand/${brand.slug}` : "/brand"}>{brand ? `${brand.nameKo} 등록 상품 보기` : "브랜드별 등록 상품 보기"}</Link>
            <Link className="text-link" href="/category">카테고리별 상품 보기</Link>
          </div>}
        </section>}

        <div className="chip-row" style={{ marginTop: 16 }}>
          {featureSearches.map((searchText) => (
            <Link key={searchText} className="chip is-soft" href={`/search?q=${encodeURIComponent(searchText)}`}>
              {searchText}
            </Link>
          ))}
        </div>

        <div className="split-grid search-overview-grid" style={{ marginTop: 12 }}>
          <div className="surface-card">
            <p className="panel-title">검색 요약</p>
            <div className="stats-grid" style={{ marginTop: 8 }}>
              <div className="metric-card">
                <p className="metric-title">검색어</p>
                <p className="metric-value" style={{ fontSize: "1.3rem" }}>
                  {query || "-"}
                </p>
                <p className="metric-copy">브랜드 + 상품명 + 용량</p>
              </div>
              <div className="metric-card">
                <p className="metric-title">{collectedComparison ? "최근 공개가 확인 면세점" : "실시간 가격 확인 면세점"}</p>
                <p className="metric-value">{comparableStoreCount}</p>
                <p className="metric-copy">{collectedComparison ? "수집본 기준" : isLoading ? "확인 중" : "비교 가능 결과"}</p>
              </div>
              <div className="metric-card">
                <p className="metric-title">{collectedComparison ? "가격 확인 시각" : "조회 시각"}</p>
                <p className="metric-value" style={{ fontSize: "1.05rem" }}>
                  {collectedComparison ? liveOffers[0]?.updatedAt ?? "최근 확인 시각 없음" : result?.searchedAt ?? (isLoading ? "확인 중" : "-")}
                </p>
                <p className="metric-copy">{collectedComparison ? "표시 가격 기준 · KST" : "공식 검색 기준"}</p>
              </div>
              <div className="metric-card">
                <p className="metric-title">가격 상태</p>
                <p className="metric-value" style={{ fontSize: "1.05rem" }}>
                  {query ? getPriceStatusLabel(aggregateStatus) : "검색 전"}
                </p>
                <p className="metric-copy">{query ? `${comparablePrices.length}개 가격` : "상품명 입력"}</p>
              </div>
            </div>
          </div>

          <aside className="feature-panel status-panel">
            <p className="panel-title">실시간 조회 상태</p>
            <div style={{ marginTop: 5 }}>
              {isLoading && <p role="status">{stores.filter(store => !result?.statuses.some(status => status.storeId === store.id)).map(store => store.name).join(" · ") || "최종 결과"} 확인 중</p>}
              {(!isLoading || result) && <StoreStatusList items={storeCards} />}
            </div>
          </aside>
        </div>

        <div className="subgrid" style={{ marginTop: 12 }}>
          {!query ? (
            <article className="surface-card search-state-card">
              <h2 className="card-title" style={{ fontSize: "1.05rem" }}>
                검색어를 입력해 주세요.
              </h2>
              <p className="section-copy">
                브랜드명, 상품명, 용량을 함께 넣으면 같은 상품 후보를 더 정확히 찾습니다.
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
              <OfficialSourceLinks query={query} />
            </article>
          ) : null}

          {liveOffers.length > 0 ? (
            <article className="surface-card">
              <div className="section-head">
                <div>
                  <h2 className="card-title" style={{ fontSize: "1.1rem" }}>
                    {pilot ? "정기 수집 확인가" : collectedComparison ? "면세점별 가격과 원본" : "공식 검색 확인가"}
                  </h2>
                  <p className="section-copy" style={{ marginTop: 6 }}>
                    {collectedComparison && collectionPending ? "저장된 가격을 표시하고 있습니다. 최신 수집본 확인 중입니다." : aggregateCopy.description}
                  </p>
                </div>
                <span className={`status-chip ${getPriceStatusTone(aggregateStatus)}`}>
                  {getPriceStatusLabel(aggregateStatus)}
                </span>
              </div>

              {(!collectedComparison || pilot) && <PriceRangeSummary pilot={pilot} offers={liveOffers} />}
              {!isLoading && <SourcePriceStatusPanel sourcePrices={sourcePrices} query={query} />}
              <BenefitApplicationPanel offers={liveOffers} />
              <OfferTable offers={liveOffers} showAd />
            </article>
          ) : null}

          {pilot && catalogMatch && <LivePriceUpdates productId={catalogMatch.id} collected={collectedOffers} live={result?.offers ?? []} now={now} />}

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
                  <p className="section-copy" style={{ marginTop: 6 }}>
                    가까운 상품 페이지
                  </p>
                </div>
              </div>

              <div className="subgrid">
                {relatedProducts.map(({ product }) => (
                  <Link key={product.id} href={`/product/${product.slug}`} className="list-item">
                    <span className="list-number">{product.brand}</span>
                    <p className="list-copy">
                      <strong>{product.displayName}</strong>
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
