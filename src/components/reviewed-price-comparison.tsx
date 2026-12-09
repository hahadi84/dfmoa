"use client";

import { useObservationClock } from "./use-observation-clock";
import { trackEvent } from "@/lib/analytics";
import { COMPARISON_WINDOW_MS, formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import { formatKrw, formatUsd, getStoreById } from "@/lib/site-data";
import type { StoreId } from "@/lib/site-data";

export type ComparisonObservation = {
  store: string;
  checkedAt: string;
  priceUsd?: number | null;
  priceKrw?: number | null;
  regularUsd?: number | null;
  discountRate?: number | null;
  url: string;
  method: "자동 확인" | "수동 확인";
  note?: string;
};

export function ReviewedPriceComparison({ rows, title, productSlug, builtAt }: {
  rows: ComparisonObservation[]; title: string; productSlug: string; builtAt: number;
}) {
  const now = useObservationClock(builtAt);
  const latestByStore = new Map<string, ComparisonObservation>();
  for (const row of rows) {
    const prior = latestByStore.get(row.store);
    if (row.priceUsd && observationState(row.checkedAt, now) === "recent" &&
        (!prior || Date.parse(row.checkedAt) > Date.parse(prior.checkedAt))) latestByStore.set(row.store, row);
  }
  const recent = [...latestByStore.values()];
  const newest = Math.max(...recent.map(row => Date.parse(row.checkedAt)));
  const prices = recent.filter(row => newest - Date.parse(row.checkedAt) <= COMPARISON_WINDOW_MS)
    .map(row => Number(row.priceUsd));
  return (
    <section className="surface-card fragrance-comparison" aria-label="동일 규격 판매가 비교">
      <h2 className="card-title">{title} 한 병 판매가</h2>
      {prices.length > 1 && <p className="fragrance-spec">최근 확인한 {prices.length}곳의 달러 표시가 차이는 {formatUsd(Math.max(...prices) - Math.min(...prices))}입니다. 개인별 쿠폰·적립금 적용 전 기준입니다.</p>}
      <div className="fragrance-stores">
        {rows.map(row => (
          <div key={row.store + row.method + row.checkedAt} className="fragrance-store">
            <h3>{getStoreById(row.store as StoreId)?.name} · {row.method}</h3>
            <div className="fragrance-price">
              <strong>{row.priceUsd ? formatUsd(row.priceUsd) : null}</strong>
              <span>{row.priceKrw ? formatKrw(row.priceKrw) : null}</span>
            </div>
            <p>{row.regularUsd ? "정상가 " + formatUsd(row.regularUsd) : ""}{row.discountRate ? " · 표시 할인율 " + row.discountRate + "%" : ""}</p>
            <small>{observationState(row.checkedAt, now) === "recent" ? "확인" : "과거 확인가"} · <time dateTime={row.checkedAt}>{formatObservationTime(row.checkedAt)} KST</time></small>
            {row.note && <p>{row.note}</p>}
            <a className="fragrance-official" href={row.url} target="_blank" rel="noreferrer"
              onClick={() => trackEvent("outbound_click_store", {
                store: row.store, product_slug: productSlug, price_krw: row.priceKrw,
                source_status: "editorial_observation", page_type: "product",
              })}>공식몰 표시가 확인 ↗</a>
          </div>
        ))}
      </div>
    </section>
  );
}
