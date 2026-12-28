import { formatKrw, getStoreById } from "@/lib/site-data";
import type { SearchHistorySummary } from "@/lib/search-types";

// Only the product-specific, verified history from the static export belongs here.
// A record remains historical even when the current offer has disappeared.
export function productHistoryRows(history: SearchHistorySummary | undefined, slug: string, now: number) {
  if (history?.subject?.type !== "product" || history.subject.key !== slug) return [];
  const cutoff = now - 90 * 86400000;
  return history.points.flatMap(({ searchedAt, bestKrwPrice: price, bestStoreId, offers }) => {
    if (!bestStoreId || price === null || !Number.isSafeInteger(price) || price <= 0) return [];
    const store = getStoreById(bestStoreId);
    if (!store || !offers.some(offer => offer.storeId === bestStoreId && offer.krwPrice === price)) return [];
    const dateTime = searchedAt.replace(" ", "T") + ":00+09:00";
    const time = Date.parse(dateTime);
    return time >= cutoff && time <= now ? [{ searchedAt, dateTime, price, store: store.shortName }] : [];
  });
}

export function PriceHistoryPanel({ rows }: { rows: ReturnType<typeof productHistoryRows> }) {
  if (!rows.length) return null;
  const prices = rows.map(row => row.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice;
  const latest = rows.slice(-3).reverse();

  return (
    <section id="price-history" aria-labelledby="price-history-heading" className="surface-card history-lite-panel" data-nosnippet="">
      <h2 className="card-title" id="price-history-heading">지난 가격 기록</h2>
      <p className="section-copy">확인 당시의 가격입니다. 현재 판매가와 재고는 면세점에서 확인하세요.</p>
      <table>
        <caption>최근 90일 기록 {rows.length}건{rows.length > latest.length && " 중 최근 3건"}</caption>
        <thead>
          <tr><th scope="col">확인 시각 (한국)</th><th scope="col">면세점</th><th scope="col">당시 표시가</th></tr>
        </thead>
        <tbody>
          {latest.map(row => (
            <tr key={row.dateTime}>
              <td><time dateTime={row.dateTime}>{row.searchedAt}</time></td>
              <td>{row.store}</td>
              <td>{formatKrw(row.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {rows.length >= 7 && (
        <div className="history-lite-chart">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="최근 90일 확인 순서에 따른 가격 추이">
            <polyline points={prices.map((price, i) => {
              const x = 2 + 96 * i / (prices.length - 1);
              const y = range ? 90 - (price - minPrice) / range * 80 : 50;
              return `${x.toFixed(2)},${y.toFixed(2)}`;
            }).join(" ")} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="history-lite-axis">
            <span>기록 최저 {formatKrw(minPrice)}</span>
            <span>기록 최고 {formatKrw(maxPrice)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
