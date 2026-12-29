"use client";

import { useState } from "react";
import { ArrowDown, ExternalLink } from "lucide-react";
import Link from "@/components/app-link";
import { benefitPeriodLabel } from "@/lib/benefit-period.mjs";
import { estimatePayment, purchaseExample } from "@/lib/deal-estimate.mjs";
import { januaryGuide, januaryOffers } from "@/lib/january-2027";
import { useBenefitDay } from "./use-benefit-day";
import styles from "./january-guide.module.css";

const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

function PaymentExamples({ today }: { today: string }) {
  const [amount, setAmount] = useState("300");
  const [rate, setRate] = useState("1400");
  const purchase = purchaseExample(amount, rate);

  return (
    <section className={styles.calculator} aria-labelledby="prices">
      <h2 id="prices">결제액 비교</h2>
      <p>멤버십 할인 후 금액을 입력하세요. 예시 환율은 달러당 1,400원이며, 각 혜택을 처음 쓰는 조건입니다.</p>
      <div className={styles.fields}>
        <label>기준 금액 (달러)
          <input inputMode="decimal" value={amount} maxLength={9} onChange={e => setAmount(e.target.value.trim())} />
        </label>
        <label>달러당 환율 (원)
          <input inputMode="decimal" value={rate} maxLength={9} onChange={e => setRate(e.target.value.trim())} />
        </label>
        <span>혜택 적용 전 <strong>{purchase ? won(purchase.krw) : "입력 확인"}</strong></span>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {!purchase ? <p role="alert">금액과 환율에 0보다 큰 숫자를 쉼표 없이 소수점 둘째 자리까지 입력하세요.</p> : (
          <table>
            <caption className="sr-only">면세점별 단일 혜택 사용 예시</caption>
            <thead><tr><th scope="col">적용 조건</th><th scope="col">차감액</th><th scope="col">예상 결제액</th></tr></thead>
            <tbody>
              {januaryOffers.map(offer => {
                if (!offer.estimate) return null;
                const { condition, tiers } = offer.estimate;
                const label = benefitPeriodLabel(offer, today);
                const result = estimatePayment(purchase, tiers);
                const reason = label === "기간 종료" || label === "시작 전" ? label
                  : !result ? "환율 확인 필요" : !result.credit ? `$${tiers[0][0]} 미만` : "";
                return (
                  <tr key={offer.id}>
                    <th scope="row">
                      <a href={`#${offer.id}`}>{offer.store}면세점 <ArrowDown size={14} aria-hidden /></a>
                      <small>{condition}{label === "오늘 종료 예정" && " · 오늘 종료 예정"}</small>
                    </th>
                    {reason || !result ? <td colSpan={2}>{reason}</td> : <>
                      <td>{won(result.credit)}</td>
                      <td><strong>{won(result.payment)}</strong></td>
                    </>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <p>면세점마다 상품가와 적용 환율이 다릅니다. 추가 적립금과 카드 할인을 합산하지 않았습니다. 결제 전 제외 브랜드와 쿠폰 잔여 여부를 확인하세요.</p>
    </section>
  );
}

export function JanuaryGuide({ buildDay }: { buildDay: string }) {
  const today = useBenefitDay() || buildDay;
  const archived = today.slice(0, 7) > januaryGuide.slug;
  return (
    <div className={styles.guide}>
      {archived ? <p>2027년 1월 기준 기록입니다. <Link href="/benefits">최근 할인·적립금 보기</Link></p>
        : <PaymentExamples today={today} />}
      <section aria-labelledby="offer-terms">
        <h2 id="offer-terms">면세점별 사용 조건과 유효기간</h2>
        <p>공식 행사 확인일 {januaryGuide.updatedAt} · 예산 소진 등으로 일찍 끝날 수 있습니다.</p>
        <nav aria-label="1월 혜택 바로가기" className={styles.links}>
          <a href="#shilla-time">신라 선착순</a>
          <a href="#shinsegae">신세계 네이버</a>
          <a href="#hyundai">현대 신한SOL</a>
          <a href="#shilla-amex">신라 아멕스</a>
          <a href="#lotte">롯데 명동본점</a>
        </nav>
        {januaryOffers.map(offer => {
          const label = benefitPeriodLabel(offer, today);
          return (
            <section className={styles.offer} id={offer.id} key={offer.id}>
              <header>
                <span>{offer.store}면세점{label && ` · ${label}`}</span>
                <h3>{offer.name}</h3>
                <small>{offer.startDate} ~ {offer.endDate}</small>
              </header>
              <div>
                {offer.estimate && <ul aria-label="구매 금액별 혜택" className={styles.tiers}>
                  {offer.estimate.tiers.map(([minimum, credit]) => (
                    <li key={minimum}>${minimum} 이상 <strong>{won(credit)}</strong></li>
                  ))}
                </ul>}
                {offer.terms.map(term => <p key={term}>{term}</p>)}
                <p className={styles.example}>{offer.example}</p>
                <a className={styles.source} href={offer.url} target="_blank" rel="noreferrer">
                  {offer.store}면세점 공식 행사 <ExternalLink size={14} aria-hidden />
                  <span className="sr-only">{offer.name} (새 창)</span>
                </a>
              </div>
            </section>
          );
        })}
      </section>
      <nav aria-label="가격과 적립금 확인" className={styles.links}>
        <Link className={styles.primary} href="/price-compare">상품 가격 비교</Link>
        <Link href="/benefits/points">적립금 사용 조건</Link>
        <Link href="/benefits">전체 할인 혜택</Link>
        <Link href="/benefit-reports">주간 혜택</Link>
      </nav>
    </div>
  );
}
