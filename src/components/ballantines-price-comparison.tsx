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

export function BallantinesPriceComparison({ product, offers, reviewedRows, now }: {
  product: Product;
  offers: LiveOffer[];
  reviewedRows: ComparisonObservation[];
  now: number;
}) {
  const lotte = reviewedRows.filter(row => row.store === "lotte" && row.priceKrw && row.priceUsd
    && observationState(row.checkedAt, now) !== "unknown")
    .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0];
  const onlinePrices: OnlinePrice[] = offers.filter(offer => offer.storeId === "shilla" || offer.storeId === "shinsegae")
    .map(offer => ({
      store: offer.storeId, krw: offer.krwPrice, usd: offer.usdPrice, time: offer.updatedAt,
      note: offer.conditionalPriceKrw ? `조건부 ${formatKrw(offer.conditionalPriceKrw)}. 로그인 후 적용 여부 확인` : "로그인 전 표시가. 출국일 재고 확인",
      url: offer.sourceUrl, status: offer.status,
    }));
  if (lotte?.priceKrw && lotte.priceUsd) {
    onlinePrices.unshift({
      store: "lotte", krw: lotte.priceKrw, usd: lotte.priceUsd, time: formatObservationTime(lotte.checkedAt),
      note: lotte.note || "회원 혜택과 출국일 재고 확인", url: lotte.url, status: "editorial_observation",
    });
  }
  return (
    <section id="purchase-comparison" className={styles.comparison} aria-labelledby="ballantines-prices">
      <h2 id="ballantines-prices">면세점·기내 가격과 구매 조건</h2>
      <p>21년 일반판 700ml 한 병 기준 · 말본 에디션과 글렌버기 제외</p>
      <table className={styles.table} aria-labelledby="ballantines-prices">
        <colgroup><col className={styles.storeCol} /><col className={styles.priceCol} /><col /></colgroup>
        <thead><tr><th scope="col">판매처</th><th scope="col">표시가</th><th scope="col">구매 조건</th></tr></thead>
        <tbody>
          {onlinePrices.map(row => (
            <tr key={row.store}>
              <th scope="row"><a href={row.url} target="_blank" rel="noreferrer" onClick={() =>
                trackEvent("outbound_click_store", {
                  store: row.store, product_id: product.id, product_slug: product.slug, price_krw: row.krw,
                  page_type: "product", source_status: row.status, cta_type: row.store === "lotte" ? "official_search" : "official_listing",
                })}>{getStoreById(row.store)?.shortName}<small>{row.store === "lotte" ? "공식 검색" : "공식몰"}</small></a></th>
              <td>
                {row.store === "lotte" && lotte && observationState(lotte.checkedAt, now) === "historical" && <small>과거 확인가</small>}
                <strong>{formatKrw(row.krw)}</strong><span>US{formatUsd(row.usd)}</span><small>{row.time}</small>
              </td>
              <td>{row.note}</td>
            </tr>
          ))}
          <tr>
            <th scope="row"><a href={jejuWhiskyCatalogue.url}
              target="_blank" rel="noreferrer" onClick={() => trackEvent("shopping_catalog_open", {
                product_id: product.id, product_slug: product.slug, airline: "jejuair", source_page: "product",
              })}>제주항공<small>카탈로그 8쪽</small></a></th>
            <td>
              {now >= Date.parse("2027-02-01T00:00:00+09:00") && <small>지난 호 가격</small>}
              <strong>{formatKrw(jejuWhiskyCatalogue.p25.krw)}</strong><span>US{formatUsd(jejuWhiskyCatalogue.p25.usd)}</span><small>2026년 12월~2027년 1월호</small>
            </td>
            <td>대상 국제선 기내 구매·수령. 탑승편 재고 확인</td>
          </tr>
        </tbody>
      </table>
      <p className={styles.footnote}>온라인 주문은 출국일 지정 인도장에서 수령합니다. 확인 시각은 한국 시간 기준입니다.</p>
    </section>
  );
}
