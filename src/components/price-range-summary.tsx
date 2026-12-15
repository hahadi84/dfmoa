import { getPriceDisplay } from "@/lib/price-display";
import { formatKrw, formatUsd, getStoreById, type Product } from "@/lib/site-data";
import { trackEvent } from "@/lib/analytics";
import type { LiveOffer } from "@/lib/search-types";
import { observationState } from "@/lib/observation-policy.mjs";
import { getSearchObservations } from "@/lib/search-observations";

type PriceRangeSummaryProps = {
  offers: LiveOffer[];
  pilot?: boolean;
  product?: Product;
  page?: "product" | "search";
};

export function PriceRangeSummary({ offers, pilot, product, page = "product" }: PriceRangeSummaryProps) {
  const { storeCount, representative } = getPriceDisplay(offers);
  if (storeCount === 1) {
    const store = getStoreById(representative.storeId);
    return (
      <div className="metric-card price-range-single">
        <p className="metric-title">{store?.name ?? representative.storeId} {representative.conditionalPriceKrw ? "최근 확인가 (로그인 전 표시가)" : "최근 확인가"}</p>
        <p className="metric-value">{formatKrw(representative.krwPrice)}</p>
        <p className="metric-copy">{formatUsd(representative.usdPrice)} · 확인 시각 <time dateTime={representative.observedAt}>{representative.updatedAt} KST</time></p>
        {representative.conditionalPriceKrw && <p className="metric-copy">조건부 할인가 {formatKrw(representative.conditionalPriceKrw)} · 적용 여부는 로그인 후 확인</p>}
        <p className="metric-copy">공개가를 확인한 면세점 1곳</p>
        {representative.manufacturerRef && <p className="metric-copy">품번 {representative.manufacturerRef} ·{" "}
          <a className="text-link" href={representative.sourceUrl} target="_blank" rel="noreferrer"
            onClick={() => trackEvent("outbound_click_store", {
              store: representative.storeId, product_id: product?.id, product_slug: product?.slug,
              price_krw: representative.krwPrice, source_status: representative.status, source_page: page,
              page_type: page, cta_type: /\/search(?:[/?]|$)/i.test(representative.sourceUrl) ? "official_search" : "official_product",
            })}>공식몰에서 확인</a></p>}
      </div>
    );
  }

  if (storeCount < 2) return null;
  const sorted = [...offers].sort((left, right) => left.krwPrice - right.krwPrice);
  const lowest = sorted[0];
  const highest = sorted[sorted.length - 1];
  const lowestStore = getStoreById(lowest.storeId);
  const highestStore = getStoreById(highest.storeId);
  const dollars = offers.map(offer => offer.usdPrice);
  if (highest.krwPrice === lowest.krwPrice) {
    return <div className="metric-card price-range-single">
      <p className="metric-title">면세점 {storeCount}곳의 원화 표시가가 같습니다.</p>
      <p className="metric-value">{formatKrw(lowest.krwPrice)}</p>
      <p className="metric-copy">판매처별 확인 시각과 할인 조건을 확인하세요.</p>
    </div>;
  }
  return (
    <>
      <div className="price-range-grid">
        <div className="metric-card">
          <p className="metric-title">최저 확인가</p>
          <p className="metric-value">
            {formatKrw(lowest.krwPrice)}
          </p>
          <p className="metric-copy">
            {lowestStore?.name ?? lowest.storeId} · {formatUsd(lowest.usdPrice)}<br />{lowest.updatedAt} KST
          </p>
        </div>

        <div className="metric-card">
          <p className="metric-title">최고 확인가</p>
          <p className="metric-value">
            {formatKrw(highest.krwPrice)}
          </p>
          <p className="metric-copy">
            {highestStore?.name ?? highest.storeId} · {formatUsd(highest.usdPrice)}<br />{highest.updatedAt} KST
          </p>
        </div>

        <div className="metric-card">
          <p className="metric-title">가격 차이</p>
          <p className="metric-value">
            {formatKrw(highest.krwPrice - lowest.krwPrice)}
          </p>
          <p className="metric-copy">{pilot ? "달러 표시가 차이 " + formatUsd(Math.max(...dollars) - Math.min(...dollars)) : storeCount + "개 운영사 기준"}</p>
        </div>
      </div>
      <p className="price-range-note">{pilot ? "같은 규격을 최근 72시간 안에 확인했고, 두 판매처의 확인 시각 차이가 24시간 이내입니다. 가격 차이는 각 면세점이 표시한 원화 기준입니다." : "최근 확인 공개가 기준입니다."} 최종 결제가는 면세점 원본에서 확인하세요.</p>
    </>
  );
}

export function HistoricalCollectedPrices({ offers, now, product, page = "product" }: {
  offers: LiveOffer[]; now: number; product?: Product; page?: "search" | "product";
}) {
  const previous = getSearchObservations(offers).filter(row => observationState(row.observedAt, now) === "historical");
  if (!previous.length) return null;
  return <section className="surface-card" aria-label="이전 확인가">
    <h2 className="card-title">이전 확인가</h2>
    {previous.map(({ storeId, priceKrw, offer, observedAt }) => offer && <p key={storeId}>
      {getStoreById(storeId)?.name} · {formatKrw(priceKrw)} ({formatUsd(offer.usdPrice)}) · 확인 시각{" "}
      <time dateTime={observedAt}>{offer.updatedAt} KST</time>{" "}
      <a className="text-link" href={offer.sourceUrl} target="_blank" rel="noreferrer"
        onClick={() => trackEvent("outbound_click_store", {
          product_id: product?.id, product_slug: product?.slug, store: storeId, source_page: page,
          page_type: page, source_status: "historical", cta_type: /\/search(?:[/?]|$)/i.test(offer.sourceUrl) ? "official_search" : "official_product",
        })}>공식몰에서 확인</a>
    </p>)}
  </section>;
}
