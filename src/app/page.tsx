import { Fragment } from "react";
import { ArrowRight, ChevronRight, Plane, Tickets } from "lucide-react";
import { HomePrices } from "@/components/home-prices";
import type { Metadata } from "next";
import "./airport-home.css";
import Link from "@/components/app-link";
import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { AdBanner } from "@/components/ad-banner";
import { SavedProductsPanel } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { SearchForm } from "@/components/search-form";
import { latestBenefitReport } from "@/lib/benefit-report-generator";
import {
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  serializeJsonLd,
} from "@/lib/json-ld";
import { readPriceSnapshotsByProductId } from "@/lib/static-price-snapshots";
import { buildSeoMetadata, HOME_OG_IMAGE } from "@/lib/seo-metadata";
import { categories, guides, products } from "@/lib/site-data";
import { getHomePriceList } from "@/lib/home-price-list";
import { flightSummary } from "@/lib/flight-categories";

export const metadata: Metadata = {
  ...buildSeoMetadata({
    title: "면세점 가격 비교 | 위스키·향수·화장품 상품 검색",
    description: "위스키·향수·화장품을 상품명과 용량으로 검색하세요. 면세모아에서 면세점별 공개 가격과 확인 시각을 비교하고, 판매처에서 할인 조건과 최종 결제액을 확인할 수 있습니다.",
    path: "/",
    image: {
      path: HOME_OG_IMAGE,
      alt: "면세점 가격비교 면세모아",
    },
  }),
  alternates: { canonical: "/", languages: { ko: "/", en: "/en", ja: "/ja", "zh-Hans": "/zh" } },
};

export default function Home() {
  const featuredGuides = guides.slice(0, 3);
  const priceSnapshotsByProductId = readPriceSnapshotsByProductId(products);
  const { buildTimestamp, prices, lowestPriceItems, hasRankedPrices } = getHomePriceList(priceSnapshotsByProductId);
  const shortcuts = [
    { slug: "royal-salute-21-700ml", label: "로얄살루트 21년" },
    { slug: "estee-lauder-anr-100ml", label: "갈색병 100ml" },
    { slug: "kiehls-ultra-facial-cream-125ml", label: "키엘 크림 125ml" },
  ];
  const categorySummaries = categories.map(category => {
    const available = prices.filter(item => item.product.categorySlug === category.slug);
    return { category, lowestItem: available[0], pricedCount: available.length };
  });

  return (
    <div className="airport-home">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd([
            buildOrganizationJsonLd(),
            buildWebsiteJsonLd(),
            buildBreadcrumbJsonLd([{ name: "홈", path: "/" }]),
          ]),
        }}
      />
      <div className="container">
        <section className="home-search">
          <div className="home-search-copy">
            <h1>면세점 가격 비교</h1>
            <p>롯데·신라·신세계·현대 면세점의 공개가를 확인하세요.</p>
            <SearchForm />
            <PriceCompareProductLinks homePlacement="search" className="home-shortcuts">
              {shortcuts.map(({ slug, label }) => (
                <Link key={slug} href={`/product/${slug}`}>{label}</Link>
              ))}
            </PriceCompareProductLinks>
          </div>
        </section>
        <Link className="home-flights" href="/flight-deals">
          <Plane size={19} aria-hidden /><strong>항공권 특가</strong>
          <span>{flightSummary}</span><ChevronRight size={17} aria-hidden />
        </Link>
        {lowestPriceItems.length > 0 && <HomePrices items={lowestPriceItems} ranked={hasRankedPrices} initialTime={buildTimestamp} />}
      </div>

      <div className="container home-recent-price-ad"><AdBanner placement="results" compact /></div>

      <div className="container">
        <SavedProductsPanel products={products} />
        <Link className="home-benefits" href={`/benefit-reports/${latestBenefitReport.slug}`}>
          <Tickets size={26} aria-hidden />
          <strong>이번 주 면세 혜택</strong>
          <span>{latestBenefitReport.storeCount}개 면세점 행사 {latestBenefitReport.sourceCount}건 · {latestBenefitReport.periodLabel}</span>
          <ChevronRight size={20} aria-hidden />
        </Link>
        <section className="home-section">
          <div className="home-section-head">
            <h2>카테고리별 면세 가격</h2>
            <Link href="/category">전체 보기<ChevronRight size={16} aria-hidden /></Link>
          </div>
          <div className="home-categories">
            {categorySummaries.map(({ category, lowestItem, pricedCount }, index) => (
              <Fragment key={category.slug}>
                <Link href={`/category/${category.slug}`} className="home-category">
                  <span className="home-category-art">
                    <SafeProductImage src={lowestItem?.imageUrl} alt="" categorySlug={category.slug} />
                  </span>
                  <span>
                    <strong>{category.name}</strong>
                    <small>{pricedCount ? `가격 확인 상품 ${pricedCount}개` : "등록 상품 보기"}</small>
                  </span>
                  <ChevronRight size={18} aria-hidden />
                </Link>
                {index === 5 && categorySummaries.length > 6 && (
                  <div className="category-inline-ad"><AdBanner placement="results" compact /></div>
                )}
              </Fragment>
            ))}
          </div>
        </section>
      </div>

      <div className="container"><AdBanner placement="results" compact /></div>

      <section className="container home-section home-guides">
        <div className="home-section-head">
          <h2>일본 여행 쇼핑 가이드</h2>
          <Link href="/japan">엔화 계산기<ChevronRight size={16} aria-hidden /></Link>
        </div>
        <div className="home-articles">
          {featuredGuides.map(guide => (
            <Link key={guide.slug} href={`/guide/${guide.slug}`}>
              <h3>{guide.title}</h3>
              <p>{guide.excerpt}</p>
            </Link>
          ))}
        </div>
        <Link className="home-gifts" href="/japan#departure-gifts">귀국편 공항별 면세 선물 보기<ArrowRight size={16} aria-hidden /></Link>
      </section>
    </div>
  );
}
