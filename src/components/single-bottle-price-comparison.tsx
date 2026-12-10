import { trackEvent } from "@/lib/analytics";
import { formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import type { LiveOffer } from "@/lib/search-types";
import type { BottleComparison } from "@/lib/single-bottle-products";
import { formatKrw, formatUsd, getStoreById, type Product } from "@/lib/site-data";
import { buildOfficialSearchUrl } from "@/lib/source-policy";
import type { ComparisonObservation } from "./reviewed-price-comparison";
import styles from "./product-price-comparison.module.css";

type PriceRow = ComparisonObservation & { sourceStatus?: string };

export function SingleBottlePriceComparison({ product, comparison, reviewedRows, offers, now }: {
  product: Product;
  comparison: BottleComparison;
  reviewedRows: ComparisonObservation[];
  offers: LiveOffer[];
  now: number;
}) {
  const observations: PriceRow[] = [...reviewedRows];
  for (const offer of offers) {
    if (offer.id !== comparison.stores[offer.storeId]?.offerId) continue;
    const checkedAt = offer.observedAt || (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(offer.updatedAt)
      ? offer.updatedAt.replace(" ", "T") + ":00+09:00" : offer.updatedAt);
    observations.push({
      store: offer.storeId,
      checkedAt,
      priceUsd: offer.usdPrice,
      priceKrw: offer.krwPrice,
      url: offer.sourceUrl,
      method: "자동 확인",
      sourceStatus: offer.status,
      note: offer.conditionalPriceKrw && offer.conditionalPriceKrw > 0
        ? `조건부 할인가 ${formatKrw(offer.conditionalPriceKrw)}. 로그인 후 적용 여부 확인`
        : comparison.stores[offer.storeId]?.purchaseNote ? undefined : "회원 할인 적용 여부는 로그인 후 확인",
    });
  }

  return (
    <section className={styles.comparison} id="public-prices" aria-labelledby={comparison.headingId}>
      <h2 id={comparison.headingId}>면세점별 가격과 혜택</h2>
      <p>{comparison.specification}</p>
      <table className={styles.table} aria-labelledby={comparison.headingId}>
        <colgroup><col className={styles.storeCol} /><col className={styles.priceCol} /><col /></colgroup>
        <thead>
          <tr><th scope="col">면세점</th><th scope="col">로그인 전 가격</th><th scope="col">{comparison.conditionsHeading}</th></tr>
        </thead>
        <tbody>
          {comparison.storeOrder.map(storeId => {
            const store = getStoreById(storeId)!;
            const details = comparison.stores[storeId];
            const row = observations.filter(item => item.store === storeId
              && (Number(item.priceUsd) > 0 || Number(item.priceKrw) > 0)
              && observationState(item.checkedAt, now) !== "unknown")
              .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0];
            const href = details?.productUrl || row?.url || buildOfficialSearchUrl(storeId, product.query) || store.siteUrl;
            const historical = row && observationState(row.checkedAt, now) === "historical";
            const isSearch = !details?.productUrl && (!row?.url || /\/search(?:[/?]|$)/i.test(href));
            return (
              <tr key={storeId}>
                <th scope="row">
                  <a href={href} target="_blank" rel="noreferrer" aria-label={store.name + (isSearch ? " 공식 검색" : " 공식 상품 보기")}
                    onClick={() => trackEvent("outbound_click_store", {
                      store: storeId, product_slug: product.slug, product_id: product.id, price_krw: row?.priceKrw,
                      source_status: row ? row.sourceStatus ?? "editorial_observation" : "unavailable",
                      page_type: "product", cta_type: isSearch ? "official_search" : "official_product",
                    })}>
                    {store.shortName}<small>{isSearch ? "공식 검색" : "공식몰"}</small>
                  </a>
                </th>
                <td>
                  {row ? <>
                    {historical && <small>과거 확인가</small>}
                    {row.priceUsd != null && row.priceUsd > 0 && <strong>{formatUsd(row.priceUsd)}</strong>}
                    {row.priceKrw != null && row.priceKrw > 0 && <span>{formatKrw(row.priceKrw)}</span>}
                    <time dateTime={row.checkedAt} title={row.method + " · 한국 시간"}>{formatObservationTime(row.checkedAt)}</time>
                  </> : "공개가 미확인"}
                </td>
                <td>
                  {row?.note && <span>{row.note}</span>}
                  {details?.purchaseNote ?? (!row?.note && "공식몰에서 확인")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={styles.footnote}>원화는 각 면세점의 확인 당시 표시가입니다. 확인 시각은 한국 시간 기준입니다.</p>
    </section>
  );
}
