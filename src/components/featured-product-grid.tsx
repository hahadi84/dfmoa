"use client";

import { useMemo, useState } from "react";
import Link from "@/components/app-link";
import { trackEvent } from "@/lib/analytics";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { getSnapshotPriceLine } from "@/lib/price-snapshot-view";
import { hasSnapshotPrice } from "@/lib/snapshot-summaries";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";
import type { Product } from "@/lib/site-data";

const STEP_SIZE = 12;

type FeaturedProductGridProps = {
  products: Product[];
  priceSnapshotsByProductId?: Record<string, ProductPriceSnapshot | null>;
};

export function FeaturedProductGrid({ products, priceSnapshotsByProductId = {} }: FeaturedProductGridProps) {
  const [visibleCount, setVisibleCount] = useState(STEP_SIZE);
  const successfulProducts = useMemo(
    () => products.filter((product) => hasSnapshotPrice(priceSnapshotsByProductId[product.id])),
    [priceSnapshotsByProductId, products]
  );
  const visibleSuccessfulProducts = successfulProducts.slice(0, visibleCount);
  const visibleProducts = visibleSuccessfulProducts;
  const hasMoreSuccessProducts = visibleCount < successfulProducts.length;

  return (
    <div className="featured-products">
      <div className="featured-product-grid">
        {visibleProducts.map((product) => {
          const priceLine = getSnapshotPriceLine(priceSnapshotsByProductId[product.id]);

          return (
            <article
              key={product.id}
              className="product-card featured-product-card"
            >
              <div className="featured-product-card-head">
                <span className="chip is-soft">{product.badge}</span>
                <FavoriteButton product={product} className="product-card-favorite" />
              </div>
              <Link
                href={`/product/${product.slug}`}
                className="featured-product-link"
                onClick={() => trackEvent("shopping_product_open", {
                  language: "ko",
                  source_page: "category",
                  category_slug: product.categorySlug,
                  placement: "product_card",
                  product_slug: product.slug,
                })}
              >
                <div className="featured-product-image">
                  <SafeProductImage
                    src={priceLine.imageUrl}
                    alt={`${product.brand} ${product.name} ${product.volume}`}
                    categorySlug={product.categorySlug}
                  />
                </div>
                <div className="featured-product-copy">
                  <h3 className="card-title">{product.query}</h3>
                  <p className="section-copy">{product.displayName}</p>
                  <p className={`featured-product-price${priceLine.isStale ? " is-stale" : ""}`}>
                    {priceLine.text}
                  </p>
                </div>
              </Link>
              <div className="product-card-actions">
                <Link className="text-link" href={`/search?q=${encodeURIComponent(product.query)}`}>
                  국내가도 비교
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <p className="featured-product-source">
        가격 확인이 완료된 상품만 표시합니다. 원본 확인이 필요한 상품은 상세 페이지와 검색에서 별도로 안내합니다.
      </p>

      <div className="featured-product-more-row">
        {hasMoreSuccessProducts ? (
          <button
            type="button"
            className="ghost-button featured-product-more"
            onClick={() => setVisibleCount((current) => Math.min(current + STEP_SIZE, successfulProducts.length))}
          >
            더보기 12개
          </button>
        ) : null}
      </div>
    </div>
  );
}
