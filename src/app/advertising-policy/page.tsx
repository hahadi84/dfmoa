import type { Metadata } from "next";
import Link from "@/components/app-link";

export const metadata: Metadata = {
  title: "광고 운영 원칙",
  description: "면세모아의 광고 게재 기준과 가격 비교 순위 산정 원칙을 안내합니다.",
  alternates: {
    canonical: "/advertising-policy",
  },
};

export default function AdvertisingPolicyPage() {
  return (
    <section className="page-section is-tight">
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <span>광고 운영 원칙</span>
        </div>

        <article className="surface-card policy-article">
          <span className="eyebrow">Advertising</span>
          <h1 className="page-title">광고 운영 원칙</h1>
          <p className="page-description">
            면세모아는 공개가 비교, 예상 결제액 계산, 공식몰 확인에 방해가 되지 않도록 광고를 배치합니다.
          </p>

          <section>
            <h2>Google AdSense 광고 운영</h2>
            <p>
              DFMOA는 Google AdSense를 통해 광고를 게재합니다. 구매 가이드와 리포트 등 정보성 콘텐츠의 본문 배너를
              중심으로 운영하며, 가격 비교, 원본 확인, 예상 실결제가 계산 흐름을 방해하지 않는 위치에 제한적으로 노출합니다.
            </p>
            <p>
              사용자는 광고 차단기를 사용할 수 있습니다. 광고 차단 여부는 상품 가격 비교, 검색 결과, 즐겨찾기 기능
              이용에 영향을 주지 않습니다.
            </p>
          </section>

          <section>
            <h2>순위 독립성</h2>
            <p>
              DFMOA는 광고 노출·클릭이 상품 가격 비교 순위에 영향을 주지 않습니다. 상품 카드와 상세 페이지의 가격
              노출은 최근 확인 공개가, 원본 링크, 상품 매칭 기준을 우선하며 광고 성과와 분리해 운영합니다.
            </p>
          </section>


          <section>
            <h2>광고 노출 제한</h2>
            <ul>
              <li>검색 결과 없음, 오류, 로딩 상태에는 광고를 과도하게 노출하지 않습니다.</li>
              <li>가격 데이터가 전혀 없는 상품 상세에서는 광고를 숨기거나 하단으로 제한합니다.</li>
              <li>원본 확인, 국내가 비교 같은 핵심 CTA 바로 옆에는 광고를 배치하지 않습니다.</li>
              <li>정책, 개인정보, 문의 성격의 페이지에서는 본문보다 광고가 먼저 보이지 않게 합니다.</li>
            </ul>
          </section>
        </article>
      </div>
    </section>
  );
}
