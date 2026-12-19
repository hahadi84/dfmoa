import { calculatorEvents } from "@/lib/calculator-events";
import { royalSaluteLotte } from "@/lib/whisky-comparison-sources";
import reviewedPrices from "../../../../data/reviewed-product-prices.json";
import type { ComparisonObservation } from "@/components/reviewed-price-comparison";
import type { Metadata } from "next";
import Link from "@/components/app-link";
import { notFound } from "next/navigation";
import { ProductPageClient } from "@/components/product-page-client";
import { readProductContext } from "@/lib/context-content";
import { buildBreadcrumbJsonLd, buildProductPageJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { buildSearchResultFromSnapshot } from "@/lib/price-snapshot-view";
import { readProductPriceSnapshot, readScheduledHistory } from "@/lib/static-price-snapshots";
import { buildProductMetadata } from "@/lib/seo-metadata";
import { getRelatedProducts } from "@/lib/related-products";
import { getCatalogPhoto } from "@/lib/catalog-photo";
import {
  getCategoryBySlug,
  getProductBySlug,
  products,
} from "@/lib/site-data";

const buildTime = Date.now();

type ProductPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return products.map((product) => ({
    slug: product.slug,
  }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    return {
      title: "상품을 찾을 수 없음",
    };
  }

  const priceSnapshot = readProductPriceSnapshot(product.id);

  return buildProductMetadata(product, priceSnapshot);
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const category = getCategoryBySlug(product.categorySlug);
  const relatedProducts = getRelatedProducts(product, buildTime);
  const priceSnapshot = readProductPriceSnapshot(product.id);
  const initialResult = { ...buildSearchResultFromSnapshot(product, priceSnapshot), history: readScheduledHistory(product) };
  const model = initialResult.productImageUrl ? undefined : getCatalogPhoto(product);
  const reviews = reviewedPrices[product.id as keyof typeof reviewedPrices] ?? [];
  const comparison: ComparisonObservation[] = reviews.map(row => ({ ...row, method: "수동 확인" }));
  if (product.id === "p29") comparison.push({
    ...royalSaluteLotte, store: "lotte", method: "수동 확인", note: "시그니처 블렌드 700ml 한 병의 로그인 전 표시가입니다.",
  });
  const productContext = readProductContext(product.slug);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "홈", path: "/" },
    { name: category?.name ?? product.categorySlug, path: `/category/${product.categorySlug}` },
    { name: product.query, path: `/product/${product.slug}` },
  ]);
  const productPageJsonLd = buildProductPageJsonLd(product, priceSnapshot);

  return (
    <section className="page-section is-tight">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([breadcrumbJsonLd, productPageJsonLd]) }}
      />
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <Link href={`/category/${product.categorySlug}`}>{category?.name}</Link>
          <span>/</span>
          <span>{product.query}</span>
        </div>

        <ProductPageClient
          key={product.id}
          reviewedRows={comparison}
          events={calculatorEvents(product)}
          categoryName={category?.name}
          initialResult={initialResult}
          modelPhoto={model && { image: model.image, title: model.title }}
          initialTime={buildTime}
          product={product}
          productContext={productContext}
          relatedProducts={relatedProducts}
        />
      </div>
    </section>
  );
}
