import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { ComparisonBoard } from "@/components/comparison-board";
import { comparisonData } from "@/lib/comparison-data";
import { readPriceSnapshotsByProductId } from "@/lib/static-price-snapshots";
import { categories, products } from "@/lib/site-data";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import demand from "../../../data/search-demand.json";
import { preservedMetadata } from "@/lib/preserved-pages";
import Link from "@/components/app-link";
import "./featured-comparisons.css";
import { SearchForm } from "@/components/search-form";

export const metadata = {
  ...preservedMetadata("/price-compare"),
  description: "예산별 면세 가격과 판매처별 확인 시각을 비교하세요. 향수 10ml당 가격, 위스키 온라인·기내 가격과 화장품 국내 결제액 차이를 확인할 수 있습니다.",
};

export default function PriceComparePage() {
  const snapshots = Object.values(readPriceSnapshotsByProductId(products)).flatMap(item => item ? [item] : []);
  const data = comparisonData({ snapshots, demand });
  const breadcrumb = buildBreadcrumbJsonLd([{ name: "홈", path: "/" }, { name: "면세점 가격 비교", path: "/price-compare" }]);
  return <PriceCompareProductLinks>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumb) }} />
    <section className="page-section is-tight">
      <div className="container comparison-page">
        <div className="breadcrumb"><Link href="/">홈</Link><span>/</span><span>면세점 가격 비교</span></div>
        <h1 className="page-title">면세점 가격 비교</h1>
        <p className="page-description">상품명이나 용량으로 검색하고 면세점별 가격을 비교하세요.</p>
        <SearchForm productLinkSource="price_compare" />
        <nav aria-label="비교 주제" className="compare-contents">
          <a href="#whisky">위스키</a><a href="#onboard">기내면세점</a>
          <a href="#sizes">향수 용량</a><a href="#perfume">향수 단가</a><a href="#beauty">화장품 국내가</a>
        </nav>
        <ComparisonBoard initial={data} builtAt={data.asOf} />
        <h2 className="section-title">판매처와 할인 조건 바로 보기</h2>
        <nav className="featured-comparisons" aria-label="상품별 면세 가격 비교">
          <Link href="/product/bleu-de-chanel-edp-100ml"><strong>블루 드 샤넬 EDP 100ml</strong><span>롯데·신라 혜택과 예상 결제액</span></Link>
          <Link href="/product/ballantines-21-700ml"><strong>발렌타인 21년 700ml</strong><span>일반판 한 병의 면세점·기내 가격</span></Link>
          <Link href="/product/johnnie-walker-blue-label-750ml"><strong>조니워커 블루라벨 750ml</strong><span>한 병의 확인가와 확인 시각</span></Link>
          <Link href="/product/royal-salute-21-700ml"><strong>로얄살루트 21년 700ml</strong><span>온라인 확인가와 기내 구매 조건</span></Link>
        </nav>
        <nav className="compare-contents" aria-label="전체 상품군">
          {categories.map(item => <Link key={item.slug} href={"/category/" + item.slug}>{item.name}</Link>)}
        </nav>
        <nav className="compare-contents" aria-label="할인 조건과 혜택">
          <Link href="/benefits">할인·적립금 조건</Link><Link href="/deals">월별 혜택</Link>
          <Link href="/benefit-reports">주간 혜택 리포트</Link><Link href="/best-seller-examples">추천 상품</Link>
        </nav>
      </div>
    </section>
  </PriceCompareProductLinks>;
}
