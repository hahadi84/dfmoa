"use client";

import { trackEvent } from "@/lib/analytics";
import { formatKrw, formatUsd, type Product } from "@/lib/site-data";
import "./royal-salute-comparison.css";

export function RoyalSaluteComparison({ product }: { product: Product }) {
  const lotteKrw = 164571;
  return (
    <section className="surface-card royal-comparison" aria-labelledby="royal-comparison-title">
      <h2 className="card-title" id="royal-comparison-title">시그니처 블렌드 700ml 한 병</h2>
      <table>
        <thead><tr><th scope="col">판매처와 가격 기준</th><th scope="col">표시가</th></tr></thead>
        <tbody>
          <tr>
            <th scope="row">
              <a href="https://kor.lottedfs.com/kr/search?comCollection=GOODS&comSearchWord=로얄살루트+21년+더"
                target="_blank" rel="noreferrer" onClick={() => trackEvent("outbound_click_store", {
                  store: "lotte", product_slug: product.slug, product_id: product.id, price_krw: lotteKrw,
                  source_status: "editorial_observation", page_type: "product", cta_type: "official_search",
                })}>롯데인터넷면세점</a>
              <small><time dateTime="2026-12-09T10:48:00+09:00">2026.12.09 10:48 KST</time> 확인</small>
            </th>
            <td><strong>{formatKrw(lotteKrw)}</strong><small>US{formatUsd(125.13)}</small></td>
          </tr>
          <tr>
            <th scope="row">
              <a href="https://static.jejuair.net/cms/images/pdf/20261124132731071.pdf#page=8"
                target="_blank" rel="noreferrer" onClick={() => trackEvent("shopping_catalog_open", {
                  product_slug: product.slug, product_id: product.id, source_page: "product", airline: "jejuair",
                })}>제주항공 국제선 기내면세</a>
              <small>2026년 12월~2027년 1월호</small>
            </th>
            <td><strong>{formatKrw(162000)}</strong><small>US{formatUsd(122)}</small></td>
          </tr>
        </tbody>
      </table>
      <p className="section-copy">롯데는 로그인 전 검색 결과의 할인가입니다. 회원 혜택과 출국일 재고는 공식몰에서, 기내 판매 여부는 탑승편에서 확인하세요.</p>
    </section>
  );
}
