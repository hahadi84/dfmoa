import { previousPrice } from "@/lib/purchase-comparison";
import { formatObservationTime } from "@/lib/observation-policy.mjs";
import type { LiveOffer, SearchHistorySummary } from "@/lib/search-types";
import { getStoreById } from "@/lib/site-data";
import styles from "./purchase-summary.module.css";

const won = (n:number) => n.toLocaleString("ko-KR")+"원";
const dollars = (n:number) => "$"+n.toLocaleString("en-US",{ minimumFractionDigits:2, maximumFractionDigits:2 });
const label = (q:LiveOffer) => getStoreById(q.storeId)?.shortName;
function shift(value:number, unit:(v:number)=>string) {
  return value === 0 ? "동일" : unit(Math.abs(value)) + (value < 0 ? " 하락" : " 상승");
}

export function PurchaseSummary({quotes,slug,history,now,onImport}:{
  quotes:LiveOffer[]; slug:string; history?:SearchHistorySummary; now:number; onImport:(at:number)=>void
}) {
  const [best,second] = quotes;
  const gap = second ? second.krwPrice - best.krwPrice : null;
  const previous = quotes.map(q => ({q,prev:previousPrice(slug,q,history,now)})).filter(row=>row.prev);
  const ties = quotes.filter(q=>q.krwPrice===best.krwPrice);
  return <section className={styles.summary} id="purchase-summary" data-nosnippet="" aria-label="구매 전 가격 비교">
    <h2>{gap === null ? label(best)+" 공개가 "+won(best.krwPrice)
      : gap ? label(best)+"가 "+label(second)+"보다 "+won(gap)+" 저렴합니다"
      : ties.map(label).join("·")+" 공개가가 같습니다"}</h2>
    <p>{gap === null ? "한 곳만 확인했습니다. 같은 규격의 국내 배송비 포함 금액과 비교해 보세요."
      : gap ? label(second)+"에서 "+label(best)+"보다 "+won(gap+1)+" 이상 더 할인받으면 순서가 바뀝니다."
      : "면세점별 쿠폰과 적립금을 뺀 결제 예정액을 비교하세요."}</p>
    <ul>{quotes.map(q=><li key={q.storeId}>
      <span>{label(q)}</span><strong>{won(q.krwPrice)}</strong>
      <small>{formatObservationTime(q.observedAt!).slice(5)} 확인</small>
    </li>)}</ul>
    {previous.map(({q,prev})=>prev && <details key={q.storeId}>
      <summary>{label(q)} 직전 관측일 대비 원화 {shift(prev.krwChange,won)} · 달러 {prev.usdChange === null ? "미확인" : shift(prev.usdChange,dollars)}</summary>
      <p>{prev.date} 기준 {won(prev.before.krwPrice)}{prev.usdChange !== null && " ("+dollars(prev.before.usdPrice!)+")"}. 이번 확인가는 {won(q.krwPrice)}{prev.usdChange !== null && " ("+dollars(q.usdPrice)+")"}입니다.
        {prev.usdChange === 0 && prev.krwChange !== 0 && " 달러 표시가는 그대로이고 원화 환산액만 달라졌습니다."}</p>
    </details>)}
    <button type="button" onClick={()=>onImport(Date.now())} aria-controls="checkout-body" id="fill-public">공개가로 비교 시작</button>
    <small>로그인 전 가격 · 재고와 수령 조건은 공식몰에서 확인하세요.</small>
  </section>;
}
