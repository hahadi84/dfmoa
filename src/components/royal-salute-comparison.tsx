"use client";

import { trackEvent } from "@/lib/analytics";
import { formatKrw, formatUsd, type Product } from "@/lib/site-data";
import { jejuWhiskyCatalogue, royalSaluteLotte } from "@/lib/whisky-comparison-sources";
import "./royal-salute-comparison.css";

export function RoyalSaluteComparison({ product }: { product: Product }) {
  const lotteKrw = royalSaluteLotte.priceKrw;
  const jejuKrw = jejuWhiskyCatalogue.p29.krw;
  return (
    <section className="royal-comparison" id="purchase-comparison" aria-labelledby="royal-comparison-title">
      <h2 id="royal-comparison-title">온라인·기내 면세 가격과 구매 조건</h2>
      <p className="royal-spec">21년 시그니처 블렌드 700ml 한 병 기준</p>
      <table aria-labelledby="royal-comparison-title">
        <colgroup><col className="royal-label-column" /><col /><col /></colgroup>
        <thead>
          <tr>
            <th scope="col">구분</th>
            <th scope="col">롯데<span>온라인 면세점</span></th>
            <th scope="col">제주항공<span>국제선 기내면세</span></th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">표시가</th>
            <td><strong>{formatKrw(lotteKrw)}</strong><small>US{formatUsd(royalSaluteLotte.priceUsd)}</small></td>
            <td><strong>{formatKrw(jejuKrw)}</strong><small>US{formatUsd(jejuWhiskyCatalogue.p29.usd)}</small></td>
          </tr>
          <tr>
            <th scope="row">구매·수령</th>
            <td>출국 전 온라인 주문<br />출국일 인도장 수령</td>
            <td>대상 국제선 탑승 후 기내에서 구매·수령</td>
          </tr>
          <tr>
            <th scope="row">구매 조건</th>
            <td>회원 혜택은 로그인 후 확인. 출국일 재고 확인</td>
            <td>일부 노선·공동운항편 제외. 탑승편 재고 확인</td>
          </tr>
          <tr>
            <th scope="row">가격 기준</th>
            <td>로그인 전 할인가<small><time dateTime={royalSaluteLotte.checkedAt}>2026.12.09 10:48 KST</time> 확인</small></td>
            <td>기내 카탈로그가<small>2026년 12월~2027년 1월호</small></td>
          </tr>
          <tr>
            <th scope="row">공식 출처</th>
            <td>
              <a href={royalSaluteLotte.url}
                target="_blank" rel="noreferrer" onClick={() => trackEvent("outbound_click_store", {
                  store: "lotte", product_slug: product.slug, product_id: product.id, price_krw: lotteKrw,
                  source_status: "editorial_observation", page_type: "product", cta_type: "official_search",
                })}>롯데 공식몰 검색</a>
            </td>
            <td>
              <a href={jejuWhiskyCatalogue.url}
                target="_blank" rel="noreferrer" onClick={() => trackEvent("shopping_catalog_open", {
                  product_slug: product.slug, product_id: product.id, source_page: "product", airline: "jejuair",
                })}>기내 카탈로그 8쪽</a>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="royal-note">위 기준으로 두 원화 표시가의 차이는 {Math.abs(lotteKrw - jejuKrw).toLocaleString("ko-KR")}원입니다.</p>
    </section>
  );
}
