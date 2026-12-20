import { ChevronRight } from "lucide-react";
import Link from "@/components/app-link";
import { JapanShoppingLink } from "@/components/japan-shopping-link";
import { SafeProductImage } from "@/components/product-image";
import { FLIGHTS_PATH, peachBaggage } from "@/lib/japan-flights";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { buildSeoMetadata } from "@/lib/seo-metadata";
import { products } from "@/lib/site-data";
import { readProductImageUrls } from "@/lib/static-price-snapshots";
import { FlightComparison } from "./flight-comparison";
import styles from "./flights.module.css";

export const metadata = buildSeoMetadata({
  title: "일본 항공권 특가 | 인천 출발 오사카·도쿄 수하물 포함 비용 계산기",
  description: "인천에서 오사카 간사이와 도쿄 나리타로 가는 항공권의 편도·왕복 조건을 확인하고, 귀국편 위탁수하물 비용까지 더해 비교하세요. 일본 쇼핑과 인천공항 면세품 수령 안내도 제공합니다.",
  path: FLIGHTS_PATH,
  image: { path: "/og/default.png", alt: "면세모아 DFMOA" },
});

const crumbs = [
  { name: "홈", path: "/" },
  { name: "일본 여행 쇼핑", path: "/japan" },
  { name: "일본 항공권 특가", path: FLIGHTS_PATH },
];
const picks = products.filter(({ slug }) => [
  "maison-margiela-lazy-sunday-morning-100ml", "kiehls-ultra-facial-cream-125ml", "johnnie-walker-blue-label-750ml",
].includes(slug));
const japanList = products.filter(({ slug }) => [
  "hibiki-harmony-700ml", "sk2-pitera-essence-230ml", "dior-sauvage-edp-100ml",
].includes(slug));

export default function JapanFlightDealsPage() {
  const images = readProductImageUrls(picks);
  return (
    <section className={`page-section is-tight ${styles.page}`}>
      <div className={`container ${styles.inner}`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([buildBreadcrumbJsonLd(crumbs)]) }} />
        <nav className="breadcrumb" aria-label="현재 위치">
          <Link href="/">홈</Link><span>/</span><Link href="/japan">일본 여행 쇼핑</Link><span>/</span><span>일본 항공권 특가</span>
        </nav>
        <h1 className="page-title">인천 출발 일본 항공권 특가</h1>
        <p className={styles.intro}>
          오사카·도쿄 항공권에 귀국할 때 부칠 짐값까지 더해 비교하세요.{" "}
          <Link className="text-link" href="/flight-deals#airline-events">항공사 이벤트 보기</Link>
        </p>
        <FlightComparison />
        <p className={styles.note}>
          피치항공 Minimum은 위탁수하물이 별도입니다. 예약 시점에 따라 금액이 달라지니 결제 전 <a href={peachBaggage} className="text-link" target="_blank" rel="noopener noreferrer">피치항공 수하물 요금표의 Zone A</a>를 확인하세요.
        </p>
        <section className={styles.shop} aria-labelledby="shopping-title">
          <h2 id="shopping-title">일본에서 살까, 출국 전에 살까?</h2>
          <p>일본 시내에서 산 물건 때문에 짐을 추가로 부친다면, 그 비용까지 더해 한국 면세점 가격과 비교하세요.</p>
          <div className={styles.products}>
            {picks.map(product => (
              <JapanShoppingLink key={product.id} href={`/product/${product.slug}`} kind="product" product={product.slug} source="japan_flight_deals">
                <SafeProductImage src={images[product.id]} alt="" categorySlug={product.categorySlug} className={styles.thumb} />
                <span>{product.query}</span><ChevronRight size={18} aria-hidden />
              </JapanShoppingLink>
            ))}
          </div>
          <div className={styles.links}>
            {japanList.map(product => (
              <JapanShoppingLink key={product.id} href={`/product/${product.slug}`} kind="product" product={product.slug} source="japan_flight_deals">
                {product.query}
              </JapanShoppingLink>
            ))}
          </div>
          <div className={styles.links}>
            <JapanShoppingLink href="/price-compare" kind="compare" source="japan_flight_deals">면세 가격 비교</JapanShoppingLink>
            <Link href="/guide/japan-shopping-price-checklist#japan-shopping-list">일본 쇼핑리스트 16선</Link>
            <Link href="/japan/destinations">일본 여행지 6곳과 도보 지도</Link>
            <Link href="/guide/japan-shopping-price-checklist#japan-liquid-baggage">향수·화장품·위스키 짐 싸는 법</Link>
            <Link href="/japan#yen-tools">엔화 계산기</Link>
            <JapanShoppingLink href="/airport/icn-t1" kind="pickup" source="japan_flight_deals">인천 T1 면세품 수령</JapanShoppingLink>
            <JapanShoppingLink href="/airport/icn-t2" kind="pickup" source="japan_flight_deals">인천 T2 면세품 수령</JapanShoppingLink>
          </div>
        </section>
      </div>
    </section>
  );
}
