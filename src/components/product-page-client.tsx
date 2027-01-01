"use client";

import { ProductFeedback } from "@/components/product-feedback";
import { getPriceDisplay, usesCollectedComparison } from "@/lib/price-display";
import { recentOffers } from "@/lib/recent-offers";
import { formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import { soldOutChecks } from "@/lib/store-checks.mjs";
import { findOtherSpecs } from "@/lib/catalog-variants";
import { startTransition, useEffect, useRef, useState } from "react";
import { comparableQuotes } from "@/lib/purchase-comparison";
import { BenefitApplicationPanel } from "@/components/benefit-application-panel";
import { CategoryTravelNotice } from "@/components/category-travel-notice";
import { RelatedProducts } from "./related-products";
import type { RelatedProduct } from "@/lib/related-products";
import { ContentContextCard } from "@/components/content-context-card";
import { DomesticPricePanel } from "@/components/domestic-price-panel";
import { CheckoutComparison, type CheckoutHandle } from "@/components/checkout-comparison";
import { EffectivePriceCalculator } from "@/components/effective-price-calculator";
import Link from "@/components/app-link";
import { OfferTable } from "@/components/offer-table";
import { PriceHistoryPanel, productHistoryRows } from "@/components/price-history-panel";
import { pilotBottle } from "@/lib/whisky-pilot.mjs";
import { useCollectedPrices } from "./use-collected-prices";
import { LivePriceUpdates } from "./live-price-updates";
import { useObservationTime } from "./use-observation-clock";
import { shinsegaeDetail } from "@/lib/shinsegae-product-details.mjs";
import { tsuyosaModels } from "@/lib/tsuyosa.mjs";
import { HistoricalCollectedPrices, PriceRangeSummary } from "@/components/price-range-summary";
import { PriceLoadingCard } from "@/components/price-loading-card";
import { PriceTarget } from "./price-target";
import { FavoriteButton, RecentProductsTracker } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { SourceHealthPanel } from "@/components/source-health-panel";
import { SourcePriceStatusPanel } from "@/components/source-price-panel";
import { StoreStatusList } from "@/components/store-status-list";
import { trackEvent } from "@/lib/analytics";
import { recordSearchArrival } from "./use-search-detail-links";
import { SingleBottlePriceComparison } from "./single-bottle-price-comparison";
import { singleBottleProducts } from "@/lib/single-bottle-products";
import { WhiskyPriceComparison } from "./whisky-price-comparison";
import { ReviewedPriceComparison, type ComparisonObservation } from "./reviewed-price-comparison";
import { AdBanner } from "./ad-banner";
import { buildDomesticPriceApiPath, buildSearchApiPath } from "@/lib/search-api-url";
import {
  buildSourcePrices,
  buildOfficialSearchUrl,
  getAggregatePriceCopy,
  getAggregatePriceStatus,
  getComparableSourcePrices,
  getPriceStatusLabel,
  getPriceStatusTone,
  getRoyalSaluteSearchLabel,
} from "@/lib/source-policy";
import type { DomesticPriceResult } from "@/lib/domestic-price-types";
import { formatKrw, formatUsd, getStoreById, stores, type Product } from "@/lib/site-data";
import type { ContentContext } from "@/lib/context-content";
import type { SearchApiResponse } from "@/lib/search-types";

function getSearchErrorMessage() {
  if (typeof window !== "undefined" && window.location.hostname === "localhost") {
    return "로컬에서는 netlify dev 기준으로 확인해 주세요.";
  }

  return "가격 정보를 불러오지 못했습니다.";
}

type ProductPageClientProps = {
  events?: import("@/lib/calculator-events").CalculatorEvent[];
  reviewedRows?: ComparisonObservation[];
  categoryName?: string;
  initialResult?: SearchApiResponse;
  modelPhoto?: { image: string; title: string };
  initialTime: number;
  product: Product;
  productContext?: ContentContext | null;
  relatedProducts: RelatedProduct[];
};

export function ProductPageClient({
  categoryName,
  reviewedRows = [],
  events,
  initialResult,
  modelPhoto,
  initialTime,
  product,
  productContext,
  relatedProducts,
}: ProductPageClientProps) {
  useEffect(() => { recordSearchArrival(product); }, [product]);
  const pilot = Boolean(pilotBottle(product.id));
  const checkout = useRef<CheckoutHandle>(null);
  const collectedComparison = usesCollectedComparison(product.id);
  const otherStrengths = product.categorySlug === "perfume" ? findOtherSpecs(product.query) : [];
  const [likeTarget, setLikeTarget] = useState<HTMLSpanElement | null>(null);
  const [result, setResult] = useState<SearchApiResponse | null>(initialResult ?? null);
  const [isLoading, setIsLoading] = useState(!initialResult);
  const [error, setError] = useState<string | null>(null);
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
    if (initialResult && !pilot) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetch(buildSearchApiPath(product.query, { productId: product.slug }), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        return (await response.json()) as SearchApiResponse;
      })
      .then((data) => {
        if (cancelled) {
          return;
        }

        startTransition(() => {
          setResult(initialResult?.history.points.length ? { ...data, history: initialResult.history } : data);
          setIsLoading(false);
          setError(null);
        });
      })
      .catch((fetchError: unknown) => {
        if (cancelled || (fetchError instanceof DOMException && fetchError.name === "AbortError")) {
          return;
        }

        startTransition(() => {
          setResult(initialResult ?? null);
          setIsLoading(false);
          setError(getSearchErrorMessage());
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialResult, pilot, product.query, product.slug]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetch(buildDomesticPriceApiPath(product.query, { productId: product.slug }), {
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
            query: product.query,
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
            query: product.query,
            result: null,
            error: "국내 판매가를 불러오지 못했습니다.",
          });
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [product.query, product.slug]);

  const bottleComparison = singleBottleProducts[product.slug];
  const { now, ready } = useObservationTime(initialTime);
  const historyRows = productHistoryRows(initialResult?.history, product.slug, now);
  const listing = shinsegaeDetail(product.id);
  const collection = useCollectedPrices(product.id);
  const daily = collection?.result ?? initialResult;
  const live = result && result !== initialResult ? result : null;
  const priceResult = daily ?? live;
  const collectedOffers = [...(daily?.offers ?? []), ...(daily?.historicalOffers ?? [])];
  // A tab can outlive both the exported page and a successful price refresh.
  const selected = daily ? recentOffers(product.id, collectedOffers, now, collection?.checks) : live?.offers ?? [];
  // Until the visitor's clock is available, show dated records only, never a computed checkout price.
  const datesPending = !ready && !pilot && selected.length > 0;
  const offers = datesPending ? [] : selected;
  const unavailableStores = soldOutChecks(product.id, now, collection?.checks)
    .filter(row => !selected.some(offer => offer.storeId === row.store));
  const blockingError = error && !daily;
  const statuses = (priceResult?.statuses ?? []).map(status => {
    const offer = offers.find(row => row.storeId === status.storeId);
    return status.offerCount && !offer
      ? { ...status, offerCount: 0, state: "empty" as const, message: "비교 기간에 해당하는 공개가가 없습니다." } : status;
  });
  const { storeCount, representative: lowestOffer } = getPriceDisplay(offers);
  const productImageUrl = daily?.productImageUrl ?? initialResult?.productImageUrl ?? lowestOffer?.imageUrl;
  // A model example is for identification only. Never pass it to offer rows or price data.
  const example = productImageUrl ? undefined : modelPhoto;
  const nameFallback = <strong className="meta-product-name">{product.query}</strong>;
  const domesticResult = domesticState.query === product.query ? domesticState.result : null;
  const domesticError = domesticState.query === product.query ? domesticState.error : null;
  const isDomesticLoading = domesticState.query !== product.query;
  const bestStore = lowestOffer ? getStoreById(lowestOffer.storeId) : undefined;
  const searchLabel = getRoyalSaluteSearchLabel(product.slug, lowestOffer?.sourceUrl);
  const sourcePrices = buildSourcePrices({ offers, statuses, query: product.query, now });
  const estimateSources = getComparableSourcePrices(sourcePrices);
  const showEstimate = !isLoading && !blockingError && !datesPending && estimateSources.length > 0;
  const usable = ready && daily && !blockingError && !collection?.unavailable && !collection?.fallback
    ? comparableQuotes(offers.filter(q => q.status !== "soldout"), now) : [];
  const isRoyalSalute = product.slug === "royal-salute-21-700ml";
  const isBallantines = product.slug === "ballantines-21-700ml";
  const hasComparisonIntro = isRoyalSalute || Boolean(bottleComparison) || isBallantines;
  const guide = product.categorySlug === "beauty" ? ["beauty", "화장품 국내 결제액과 비교하기"]
    : product.categorySlug === "liquor" ? ["whisky", "21년 위스키 온라인·기내 가격 비교"]
    : product.id === "p1" ? ["creed", "어벤투스 50ml와 100ml 비교"]
    : ["p9", "p116", "p117", "p118"].includes(product.id) ? ["sizes", "도손 50ml와 100ml 비교"]
    : product.categorySlug === "perfume" ? ["perfume", "다른 면세 향수 10ml당 가격 보기"] : null;
  const showCollectionUnavailableNotice = !datesPending && !isLoading && !offers.length;
  // An individual retailer can fail even when others simply have no matching strength.
  const strengthUnconfirmed = otherStrengths.length > 0 && showCollectionUnavailableNotice && !blockingError;
  const historyOnly = showCollectionUnavailableNotice &&
    collectedOffers.some(row => observationState(row.observedAt, now) === "historical");
  const aggregateStatus = strengthUnconfirmed || historyOnly || datesPending ? "unavailable" : getAggregatePriceStatus(sourcePrices);
  const statusTitle = datesPending ? "확인 시각별 기록" : historyOnly ? "이전 확인가만 있음"
    : strengthUnconfirmed ? "공개가 미확인" : getAggregatePriceCopy(sourcePrices).title;
  const storeCards = statuses.map((status) => {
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

  return (
    <div className="detail-grid">
      <RecentProductsTracker product={product} />
      <div>
        <div className="product-heading">
          <h1 className={hasComparisonIntro ? "fragrance-heading" : "page-title"}>{product.query}{product.id === "p9" ? " 규격 확인" : bottleComparison || isBallantines ? " 면세점 가격 비교" : " 면세 가격"}</h1>
          <FavoriteButton product={product} />
        </div>
        {!hasComparisonIntro && <p className="section-copy">{product.displayName}</p>}
        {(!hasComparisonIntro || product.id === "p17") && <p className="page-description">{product.summary}</p>}
        {showCollectionUnavailableNotice && (
          <div className="product-checkout-note">
            <span>{historyOnly || historyRows.length
              ? "최근 72시간 안에 확인한 공개가가 없습니다."
              : "같은 규격의 공개가를 확인하지 못했습니다."}</span>
            <a className="text-link" href="#public-prices">면세점별 판매처 보기</a>
            {historyRows.length > 0 && <a className="text-link" href="#price-history">지난 가격 기록 보기</a>}
          </div>
        )}
        <CheckoutComparison key={"checkout-" + product.slug} slug={product.slug} volume={product.volume} hasPrice={datesPending || showEstimate}
          ref={checkout} quotes={usable} history={initialResult?.history} now={now} />
        <PriceTarget key={"goal-"+product.slug} product={product} price={usable[0]?.krwPrice} />
        {product.id === "p52" && <section className="model-checks" aria-label="다이얼별 모델 번호">
          {tsuyosaModels.map(model => (
            <div key={model.ref}>
              <strong>{model.dial} · {model.ref}</strong>
              <a href={model.url} target="_blank" rel="noreferrer" aria-label={model.ref + " 시티즌 공식 사양"}>공식 사양</a>
              <a href={buildOfficialSearchUrl("shilla", model.ref) ?? undefined} target="_blank" rel="noreferrer"
                aria-label={model.ref + " 신라면세점 검색"}
                onClick={() => trackEvent("outbound_click_store", {
                  product_id: product.id, product_slug: product.slug, store: "shilla", model_ref: model.ref,
                  source_page: "product", source_status: "unavailable", cta_type: "official_search",
                })}>신라 검색</a>
            </div>
          ))}
        </section>}
        {product.id === "p9" && <a className="text-link product-reference" href="https://us.diptyqueparis.com/en-us/pages/do-son-collection"
          target="_blank" rel="noreferrer">딥티크 공식 컬렉션에서 규격 확인</a>}
        {unavailableStores.length > 0 && <div className="product-collection-status">
          <strong>확인 당시 품절 · 가격 비교에서 제외</strong>
          <span>{unavailableStores.map(row =>
            <a key={row.store} className="text-link" href={row.url} target="_blank" rel="noopener noreferrer">
              {stores.find(store => store.id === row.store)?.shortName} {formatObservationTime(row.checkedAt).slice(5)} 확인{" "}
            </a>)}</span>
        </div>}
        {listing && !selected.length && !bottleComparison && (
          <a className="text-link product-reference" href={listing.url} target="_blank" rel="noopener noreferrer"
            onClick={() => trackEvent("outbound_click_store", {
              product_id: product.id, product_slug: product.slug, store: "shinsegae",
              source_status: "unavailable", source_page: "product", page_type: "product", cta_type: "official_product",
            })}>
            신세계면세점에서 품번 {listing.ref} 확인하기 ↗
          </a>
        )}
        {otherStrengths.length > 0 && <nav aria-label="같은 향수의 다른 규격" className="product-spec-links">
          {otherStrengths.sort((a, b) => Number(a.id === "p9") - Number(b.id === "p9")).map(other => (
            <Link key={other.id} href={`/product/${other.slug}`} onClick={() => trackEvent("shopping_product_open", {
              source_page: "product", placement: "other_spec", product_id: other.id, product_slug: other.slug, source_product_id: product.id,
            })}>
              {other.id === "p9" ? "EDT 75ml 규격 확인" : other.displayName.replace("Diptyque Do Son ", "") + " 가격 보기"}
            </Link>
          ))}
        </nav>}
        {(isRoyalSalute || isBallantines) && <WhiskyPriceComparison product={product} reviewedRows={reviewedRows} offers={selected} now={now} />}
        {bottleComparison && collection?.unavailable && <p role="status" className="section-copy">가격을 새로 불러오지 못했습니다. 저장된 기록의 확인 시각을 확인하세요.</p>}
        {bottleComparison && <SingleBottlePriceComparison product={product} comparison={bottleComparison}
          reviewedRows={reviewedRows.filter(row => !unavailableStores.some(notice => notice.store === row.store &&
            Date.parse(notice.checkedAt) >= Date.parse(row.checkedAt)))}
          offers={collectedOffers} now={now} datesPending={datesPending} />}
        {product.id === "p12" && showEstimate && (
          <a className="text-link product-reference" href="#effective-price">예상 결제액 계산</a>
        )}

        {historyOnly && !pilot && !bottleComparison && <HistoricalCollectedPrices offers={collectedOffers} now={now} product={product} />}
        {bottleComparison ? (
          offers.length > 0 && <AdBanner placement="results" />
        ) : <div id="public-prices" className="surface-card" style={{ marginTop: 10 }}>
          <div className="section-head">
            <div>
              <h2 className="card-title" style={{ fontSize: "1.1rem" }}>
                {datesPending ? "면세점별 가격 확인 기록" : strengthUnconfirmed ? "현재 이 규격의 공개가를 확인하지 못했습니다."
                  : showCollectionUnavailableNotice ? "면세점별 공식 판매처"
                  : pilot ? "정기 수집 확인가" : reviewedRows.length || isRoyalSalute ? "정기 수집으로 확인한 공개가" : "최근 확인 공개가"}
              </h2>
              <p className="section-copy" style={{ marginTop: 6 }}>
                {strengthUnconfirmed ? "아래 공식몰에서 같은 농도와 용량의 상품을 찾아보세요."
                  : pilot && !collection ? "저장된 가격을 표시하고 있습니다. 최신 수집본 확인 중입니다." : "최종 결제가는 면세점 원본에서 확인해 주세요."}
              </p>
            </div>
          </div>

          {isLoading ? <PriceLoadingCard description="면세점별 공개가와 혜택 태그를 확인하고 있습니다." /> : null}
          {collection?.unavailable && <p role="status">최신 수집본을 불러오지 못했습니다. 저장된 기록의 확인 시각을 확인하세요.</p>}
          {error && daily && <p className="section-copy">실시간 조회에 실패했습니다. 정기 수집 기록을 기준으로 표시합니다.</p>}
          {blockingError ? (
            <div className="empty-state search-state-card">
              <strong>{error}</strong>
              <span>공식 면세점 링크에서 현재 판매 여부를 확인해 주세요.</span>
              <SourcePriceStatusPanel sourcePrices={sourcePrices} query={product.query} showIntro={false} product={product} />
            </div>
          ) : null}

          {datesPending && <SourcePriceStatusPanel
            sourcePrices={buildSourcePrices({ offers: selected, statuses, query: product.query, now })}
            query={product.query} product={product} datedOnly showIntro={false} />}
          {!isLoading && !blockingError && !datesPending ? (
            <>
              {offers.length ? <PriceRangeSummary product={product} pilot={collectedComparison} offers={offers} /> : null}
              <SourcePriceStatusPanel sourcePrices={sourcePrices} query={product.query} showIntro={false} product={product} />
              {offers.length ? <BenefitApplicationPanel offers={offers} productSlug={product.slug} productId={product.id} /> : null}
              {offers.length ? <OfferTable offers={offers} productImageUrl={productImageUrl} productSlug={product.slug} productId={product.id} showAd /> : null}
            </>
          ) : null}
        </div>}

        {!historyOnly && !pilot && !bottleComparison && <HistoricalCollectedPrices offers={collectedOffers} now={now} product={product} />}
        {pilot && <LivePriceUpdates productId={product.id} productSlug={product.slug} page="product" collected={collectedOffers} live={live?.offers ?? []} now={now} />}
        {!bottleComparison && reviewedRows.length > 0 && <details className="surface-card">
          <summary>{isRoyalSalute || isBallantines ? "롯데면세점 이전 확인가 보기" : "수동 확인 기록 보기"}</summary>
          <ReviewedPriceComparison title={product.query} productSlug={product.slug} rows={reviewedRows} builtAt={initialTime} />
        </details>}

        {showEstimate ? (
          <EffectivePriceCalculator key={"estimate-"+product.slug} events={events} product={product} pricedSources={estimateSources}
            canTransfer={source => usable.some(q => q.storeId === source.sourceId && q.krwPrice === source.price)}
            onTransfer={(store, amount) => checkout.current?.applyEstimate(store, amount)} />
        ) : null}


        {!isLoading && !blockingError ? (
          <DomesticPricePanel
            domestic={domesticResult}
            dutyFreeLowestOffer={lowestOffer}
            error={domesticError}
            isLoading={isDomesticLoading}
            query={product.query}
          />
        ) : null}

        {guide && <Link className="text-link product-reference" href={"/price-compare#" + guide[0]}
          onClick={() => trackEvent("shopping_compare_open", {
            source_page: "product", product_id: product.id, product_slug: product.slug, placement: guide[0],
          })}>{guide[1]}</Link>}
        {relatedProducts.length > 0 && <RelatedProducts source={product} categoryName={categoryName}
          items={relatedProducts} now={now} />}

        {productContext && <ContentContextCard context={productContext} title="상품 배경과 면세 구매 체크" />}

        <PriceHistoryPanel rows={historyRows} />

        <details className="surface-card product-source-details">
          <summary>면세점별 조회 상태와 확인 시각</summary>
          <div className="split-grid">
            <div>
              {storeCards.length ? <StoreStatusList items={storeCards} showDescription /> : null}
              {!isLoading && !storeCards.length ? <p className="empty-state">연결 결과가 없습니다.</p> : null}
            </div>
            {!isLoading && !blockingError ? <SourceHealthPanel sourceHealth={priceResult?.sourceHealth ?? []} /> : null}
          </div>
        </details>

        <CategoryTravelNotice categorySlug={product.categorySlug} />
        <ProductFeedback target={likeTarget} key={product.slug} slug={product.slug} />
      </div>

      <aside className="sticky-panel">
        <div className="meta-panel">
          {productImageUrl || example ? (
            <div className="detail-product-visual">
              <SafeProductImage
                src={productImageUrl ?? example?.image}
                alt={example ? `${product.displayName} 모델 예시 · ${example.title}` : `${product.displayName} 대표 이미지`}
                categorySlug={product.categorySlug}
                fallback={example && nameFallback}
              />
              {example && <small>모델 예시 · 색상과 구성은 다를 수 있습니다.</small>}
            </div>
          ) : nameFallback}
          <div className="meta-action-row">
            <span className={`status-chip ${getPriceStatusTone(aggregateStatus)}`}>
              {datesPending ? "저장 기록" : historyOnly ? "이전 확인가" : getPriceStatusLabel(aggregateStatus)}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}><span id="product-like-action" ref={setLikeTarget} /><FavoriteButton product={product} /></div>
          </div>
          <p className="meta-kicker">{bottleComparison || isRoyalSalute ? "정기 수집 표시가" : storeCount > 1 ? "최저 확인가" : lowestOffer?.conditionalPriceKrw ? "로그인 전 표시가" : lowestOffer ? "최근 확인가" : "공개가 상태"}</p>
          <p className={`meta-value${lowestOffer ? "" : " is-state"}`}>
            {lowestOffer ? formatKrw(lowestOffer.krwPrice) : statusTitle}
          </p>
          <p className="price-subtle">
            {lowestOffer
              ? `${formatUsd(lowestOffer.usdPrice)} · 가격 기준 시각: ${lowestOffer.updatedAt}`
              : "공식 면세점 링크에서 직접 확인"}
          </p>

          <div className="meta-list">
            <div className="meta-item">
              <span>면세점</span>
              <strong>{bestStore?.name ?? "원본 확인 필요"}</strong>
            </div>
            <div className="meta-item">
              <span>공항</span>
              <strong>{lowestOffer?.pickupAirports.join(" · ") || "원본에서 확인"}</strong>
            </div>

          </div>

          {lowestOffer ? (
            <a
              className="button"
              href={lowestOffer.sourceUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("outbound_click_store", {
                store: lowestOffer.storeId,
                product_id: product.id,
                product_slug: product.slug,
                price_krw: lowestOffer.krwPrice,
                source_status: lowestOffer.status,
                page_type: "product",
                source_page: "product",
                cta_type: searchLabel || /\/search(?:[/?]|$)/i.test(lowestOffer.sourceUrl) ? "official_search" : "official_product",
              })}
            >
              {searchLabel ?? "원본에서 확인"}
            </a>
          ) : null}

          <Link className="ghost-button" href={`/search?q=${encodeURIComponent(product.query)}`}>
            검색 결과
          </Link>
        </div>
      </aside>
    </div>
  );
}
