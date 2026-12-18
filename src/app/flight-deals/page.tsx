import Link from "@/components/app-link";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { buildSeoMetadata } from "@/lib/seo-metadata";
import { FlightBoard } from "./flight-board";
import { AirlinePromotions } from "./airline-promotions";
import styles from "./board.module.css";

const path = "/flight-deals";
export const metadata = buildSeoMetadata({
  title: "항공권 특가와 항공사 이벤트 | 노선별 운임·수하물 비용 비교",
  description: "노선별 특가와 위탁수하물 비용을 비교하고 항공사별 운임 할인, 결제 혜택, 수하물 쿠폰과 면세 제휴의 행사 기간과 탑승 조건을 확인하세요.",
  path,
  image: { path: "/og/default.png", alt: "면세모아 DFMOA" },
});

export default function FlightDealsPage() {
  const crumbs = [{ name: "홈", path: "/" }, { name: "항공권 특가", path }];
  return (
    <section className={`page-section is-tight ${styles.page}`}>
      <div className="container">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([buildBreadcrumbJsonLd(crumbs)]) }} />
        <nav className="breadcrumb" aria-label="현재 위치"><Link href="/">홈</Link><span>/</span><span>항공권 특가</span></nav>
        <h1 className="page-title">항공권 특가와 항공사 이벤트</h1>
        <div className={styles.intro}>
          <p>노선을 선택하면 위탁수하물 비용을 포함한 왕복 항공료를 비교할 수 있습니다.</p>
          <a href="#airline-events">항공사 이벤트 보기 <span aria-hidden>↓</span></a>
        </div>
        <FlightBoard />
        <AirlinePromotions />
        <aside className={styles.guide}>
          <h2>왕복 비용을 비교할 때</h2>
          <p>편도 시작가에는 귀국편이 빠져 있습니다. 같은 날짜의 귀국편 운임을 따로 확인하세요.</p>
          <p>쇼핑한 짐을 올 때만 부친다면 계산기에서 ‘귀국편만’을 고르세요. 이미 포함된 수하물은 추가 요금에 0원을 입력합니다.</p>
          <div><Link href="/price-compare">면세 가격 비교</Link><Link href="/airport">공항별 면세품 수령 안내</Link></div>
        </aside>
      </div>
    </section>
  );
}
