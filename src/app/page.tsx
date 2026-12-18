import { Fragment } from "react";
import { ArrowRight, ChevronRight, Plane, Tickets } from "lucide-react";
import { HomeCategoryCount, HomePriceProvider, HomePriceShelf } from "@/components/home-prices";
import type { Metadata } from "next";
import "./airport-home.css";
import Link from "@/components/app-link";
import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { AdBanner } from "@/components/ad-banner";
import { SavedProductsPanel } from "@/components/product-actions";
import { CategoryPicture } from "@/components/product-image";
import { SearchForm } from "@/components/search-form";
import { latestBenefitReport } from "@/lib/benefit-report-generator";
import {
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  serializeJsonLd,
} from "@/lib/json-ld";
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
  return <HomePriceProvider initial={getHomePriceList()}><HomeContent /></HomePriceProvider>;
}

function HomeContent() {
  const featuredGuides = guides.slice(0, 3);
  const shortcuts = [
    { slug: "royal-salute-21-700ml", label: "로얄살루트 21년" },
    { slug: "estee-lauder-anr-100ml", label: "갈색병 100ml" },
    { slug: "kiehls-ultra-facial-cream-125ml", label: "키엘 크림 125ml" },
  ];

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
        <HomePriceShelf />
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
            {categories.map((category, index) => (
              <Fragment key={category.slug}>
                <Link href={`/category/${category.slug}`} className="home-category">
                  <CategoryPicture slug={category.slug} />
                  <span>
                    <strong>{category.name}</strong>
                    <HomeCategoryCount slug={category.slug} />
                  </span>
                  <ChevronRight size={18} aria-hidden />
                </Link>
                {index === 5 && categories.length > 6 && (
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
