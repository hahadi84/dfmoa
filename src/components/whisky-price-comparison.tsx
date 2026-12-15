import { trackEvent } from "@/lib/analytics";
import { formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import type { LiveOffer } from "@/lib/search-types";
import { formatKrw, formatUsd, getStoreById, type Product, type StoreId } from "@/lib/site-data";
import type { ComparisonObservation } from "./reviewed-price-comparison";
import { jejuWhiskyCatalogue } from "@/lib/whisky-comparison-sources";
import styles from "./product-price-comparison.module.css";

type OnlinePrice = {
  store: StoreId;
  krw: number;
  usd: number;
  time: string;
  note: string;
  url: string;
  status: string;
};

export function WhiskyPriceComparison({ product, offers, reviewedRows, now }: {
  product: Product;
  offers: LiveOffer[];
  reviewedRows: ComparisonObservation[];
  now: number;
}) {
  const royal = product.id === "p29";
  const catalogue = royal ? jejuWhiskyCatalogue.p29 : jejuWhiskyCatalogue.p25;
  const catalogueExpired = now >= Date.parse("2027-02-01T00:00:00+09:00");
  const lotte = reviewedRows.filter(row => row.store === "lotte" && row.priceKrw && row.priceUsd
    && observationState(row.checkedAt, now) === "recent")
    .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0];
  const onlinePrices: OnlinePrice[] = offers
    .map(offer => ({
      store: offer.storeId, krw: offer.krwPrice, usd: offer.usdPrice, time: offer.updatedAt,
      note: offer.conditionalPriceKrw ? `조건부 ${formatKrw(offer.conditionalPriceKrw)}. 로그인 후 적용 여부 확인` : "로그인 전 표시가. 출국일 재고 확인",
      url: offer.sourceUrl, status: offer.status,
    }));
  if (lotte?.priceKrw && lotte.priceUsd && !onlinePrices.some(price => price.store === "lotte")) {
    onlinePrices.push({
      store: "lotte", krw: lotte.priceKrw, usd: lotte.priceUsd, time: formatObservationTime(lotte.checkedAt),
      note: lotte.note || "회원 혜택과 출국일 재고 확인", url: lotte.url, status: "editorial_observation",
    });
  }
  return (
    <section id="purchase-comparison" className={styles.comparison} aria-labelledby="whisky-prices">
      <h2 id="whisky-prices">면세점·기내 가격과 구매 조건</h2>
      <p>{royal ? product.summary : "21년 일반판 700ml 한 병 기준 · 말본 에디션과 글렌버기 제외"}</p>
      {!onlinePrices.length && <p className={styles.notice}>최근 72시간 이내에 확인한 온라인 가격이 없습니다.</p>}
      {Boolean(onlinePrices.length || !catalogueExpired) && <table className={styles.table} aria-labelledby="whisky-prices">
        <colgroup><col className={styles.storeCol} /><col className={styles.priceCol} /><col /></colgroup>
        <thead><tr><th scope="col">판매처</th><th scope="col">표시가</th><th scope="col">구매 조건</th></tr></thead>
        <tbody>
          {onlinePrices.map(row => (
            <tr key={row.store}>
              <th scope="row"><a href={row.url} target="_blank" rel="noreferrer" onClick={() =>
                trackEvent("outbound_click_store", {
                  store: row.store, product_id: product.id, product_slug: product.slug, price_krw: row.krw,
                  page_type: "product", source_page: "product", source_status: row.status,
                  cta_type: /\/search(?:[/?]|$)/i.test(row.url) ? "official_search" : "official_listing",
                })}>{getStoreById(row.store)?.shortName}<small>{/\/search(?:[/?]|$)/i.test(row.url) ? "공식 검색" : "공식몰"}</small></a></th>
              <td>
                <strong>{formatKrw(row.krw)}</strong><span>US{formatUsd(row.usd)}</span><small>{row.time}</small>
              </td>
              <td>{row.note}</td>
            </tr>
          ))}
          {!catalogueExpired && <tr>
            <th scope="row"><a href={jejuWhiskyCatalogue.url}
              target="_blank" rel="noreferrer" onClick={() => trackEvent("shopping_catalog_open", {
                product_id: product.id, product_slug: product.slug, airline: "jejuair", source_page: "product",
              })}>제주항공<small>카탈로그 8쪽</small></a></th>
            <td>
              <strong>{formatKrw(catalogue.krw)}</strong><span>US{formatUsd(catalogue.usd)}</span><small>2026년 12월~2027년 1월호</small>
            </td>
            <td>대상 국제선 기내 구매·수령. 탑승편 재고 확인</td>
          </tr>}
        </tbody>
      </table>}
      {catalogueExpired && <p>기내 카탈로그의 적용 기간이 끝났습니다. 탑승편의 판매가를 확인하세요.</p>}
      <p className={styles.footnote}>온라인 주문은 출국일 지정 인도장에서 수령합니다. 확인 시각은 한국 시간 기준입니다.</p>
    </section>
  );
}
