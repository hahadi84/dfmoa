"use client";

import { useState } from "react";
import Link from "@/components/app-link";
import { trackEvent } from "@/lib/analytics";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { isListedCategoryProduct, type CategoryProduct } from "@/lib/category-products";
import { isSnapshotImageFresh, isSnapshotStale } from "@/lib/price-snapshot-view";

const STEP_SIZE = 12;

export function FeaturedProductGrid({ rows }: { rows: CategoryProduct[] }) {
  const [visibleCount, setVisibleCount] = useState(STEP_SIZE);
  const listed = rows.filter(isListedCategoryProduct);

  return (
    <div className="featured-products">
      <div className="featured-product-grid">
        {listed.slice(0, visibleCount).map(({ product, price }) => {
          const stale = Boolean(price.observedAt && isSnapshotStale(price.observedAt));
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
                    src={isSnapshotImageFresh(price.observedAt) ? price.imageUrl : null}
                    alt={`${product.brand} ${product.name} ${product.volume}`}
                    categorySlug={product.categorySlug}
                  />
                </div>
                <div className="featured-product-copy">
                  <h3 className="card-title">{product.query}</h3>
                  <p className="section-copy">{product.displayName}</p>
                  <p className={`featured-product-price${stale ? " is-stale" : ""}`}>
                    {price.text}{stale ? " · 과거 관측 가격" : ""}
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
        상품 상세에서 면세점별 확인 시각과 공식 판매처를 확인하세요.
      </p>

      <div className="featured-product-more-row">
        {visibleCount < listed.length ? (
          <button
            type="button"
            className="ghost-button featured-product-more"
            onClick={() => setVisibleCount((current) => Math.min(current + STEP_SIZE, listed.length))}
          >
            더보기 12개
          </button>
        ) : null}
      </div>
    </div>
  );
}
