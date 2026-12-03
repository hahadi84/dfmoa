import { calculatorEvents } from "@/lib/calculator-events";
import reviewedPrices from "../../../../data/reviewed-product-prices.json";
import { ReviewedPriceComparison, type ComparisonObservation } from "@/components/reviewed-price-comparison";
import type { Metadata } from "next";
import Link from "@/components/app-link";
import { notFound } from "next/navigation";
import { ProductPageClient } from "@/components/product-page-client";
import { readProductContext } from "@/lib/context-content";
import { buildBreadcrumbJsonLd, buildProductPageJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { buildSearchResultFromSnapshot } from "@/lib/price-snapshot-view";
import { readProductPriceSnapshot, readScheduledHistory } from "@/lib/static-price-snapshots";
import { buildProductMetadata } from "@/lib/seo-metadata";
import {
  getCategoryBySlug,
  getProductBySlug,
  getRelatedProducts,
  products,
} from "@/lib/site-data";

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
  const relatedProducts = getRelatedProducts(product.categorySlug, product.id);
  const priceSnapshot = readProductPriceSnapshot(product.id);
  const initialResult = { ...buildSearchResultFromSnapshot(product, priceSnapshot), history: readScheduledHistory(product) };
  const reviews = reviewedPrices[product.id as keyof typeof reviewedPrices] ?? [];
  const comparison: ComparisonObservation[] = [];
  if (reviews.length) {
    for (const [store, source] of Object.entries(priceSnapshot?.sources ?? {})) {
      const item = source.items[0];
      const checkedAt = item?.fetchedAt || source.fetchedAt;
      const url = item?.priceEvidenceUrl || item?.url || source.searchUrl;
      if (item && checkedAt && url) comparison.push({
        store, checkedAt, url, method: "자동 확인", priceUsd: item.priceUsd,
        priceKrw: item.priceKrw, regularUsd: item.regularUsdPrice, discountRate: item.discountRate,
      });
    }
    comparison.push(...reviews.map(row => ({ ...row, method: "수동 확인" as const })));
  }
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
          reviewedComparison={comparison.length ? <ReviewedPriceComparison title={product.query} rows={comparison} builtAt={Date.now()} /> : null}
          events={calculatorEvents(product)}
          categoryName={category?.name}
          initialResult={initialResult}
          initialTime={Date.now()}
          product={product}
          productContext={productContext}
          relatedProducts={relatedProducts}
        />
      </div>
    </section>
  );
}
