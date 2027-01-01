"use client";

import { useMemo, useState } from "react";
import Link from "@/components/app-link";
import { FavoriteButton, useFavoriteProducts, useRecentProducts } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { SearchForm } from "@/components/search-form";
import { trackEvent } from "@/lib/analytics";
import { brandLandings } from "@/lib/seo-content";
import { usePriceCollections, type Collection } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";
import { recentOffers } from "@/lib/recent-offers";
import { comparableQuotes } from "@/lib/purchase-comparison";
import { PriceTarget } from "./price-target";
import { buildSourcePrices, formatDisplayTimestamp, getAggregatePriceStatus, getComparableSourcePrices, getPriceStatusLabel, getPriceStatusTone } from "@/lib/source-policy";
import { categories, formatKrw, getCategoryBySlug, getStoreById, products, type Product, type StoreId } from "@/lib/site-data";
import type { SourcePrice } from "@/lib/search-types";

type FavoritesPageClientProps = {
  popularProducts: Product[];
  productImages: Record<string, string>;
};

export function FavoritesPageClient({ popularProducts, productImages }: FavoritesPageClientProps) {
  const favorites = useFavoriteProducts();
  const recentProducts = useRecentProducts();
  const productBySlug = useMemo(() => new Map(products.map((product) => [product.slug, product])), []);
  const favoriteProducts = useMemo(
    () =>
      favorites
        .map((favorite) => productBySlug.get(favorite.slug))
        .filter((product): product is Product => Boolean(product)),
    [favorites, productBySlug]
  );
  const recentKnownProducts = useMemo(
    () =>
      recentProducts
        .map((recent) => productBySlug.get(recent.slug))
        .filter((product): product is Product => Boolean(product))
        .slice(0, 8),
    [productBySlug, recentProducts]
  );
  const [limit,setLimit] = useState(12);
  const visible = favoriteProducts.slice(0,limit);
  const ids = useMemo(()=>favoriteProducts.slice(0,limit).map(product=>product.id),[favoriteProducts,limit]);
  const insights = usePriceCollections(ids);
  const now = useObservationClock(0);

  return (
    <div className="favorites-page">
      <div className="favorites-hero surface-card">
        <span className="eyebrow">Retention</span>
        <h1 className="page-title">관심상품</h1>
        <p className="page-description">
          목표가를 저장하고 다시 방문하면 최근 확인한 공개가와의 차이를 볼 수 있습니다.
        </p>
        <SearchForm compact />
      </div>

      {favoriteProducts.length ? (
        <div className="favorite-insight-grid">
          {visible.map((product) => (
            <FavoriteInsightCard
              key={product.slug}
              product={product}
              imageUrl={productImages[product.id]}
              insight={insights[product.id]} now={now}
            />
          ))}
          {limit < favoriteProducts.length && <button className="ghost-button" type="button" onClick={()=>setLimit(n=>n+12)}>관심상품 더 보기</button>}
        </div>
      ) : (
        <EmptyFavoritesState recentProducts={recentKnownProducts} popularProducts={popularProducts} productImages={productImages} />
      )}

      <div style={{ marginTop: 12 }}>
        <article className="surface-card">
          <span className="eyebrow">Recently Viewed</span>
          <h2 className="card-title">최근 본 상품</h2>
          {recentKnownProducts.length ? (
            <div className="compact-product-list">
              {recentKnownProducts.map((product) => (
                <Link key={product.slug} className="compact-product-row" href={`/product/${product.slug}`}>
                  <SafeProductImage src={productImages[product.id]} alt={`${product.displayName} 이미지`} categorySlug={product.categorySlug} />
                  <span>
                    <strong>{product.displayName}</strong>
                    <small>{product.brand} · {product.volume}</small>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="section-copy">최근 본 상품이 쌓이면 이곳에서 이어서 확인할 수 있습니다.</p>
          )}
        </article>

      </div>
    </div>
  );
}

function FavoriteInsightCard({
  product,
  imageUrl,
  insight, now,
}: {
  product: Product;
  imageUrl?: string;
  insight?: Collection; now:number;
}) {
  const offers = insight?.result ? recentOffers(product.id, insight.result.offers.filter(row=>row.status!=="soldout"),now,insight.checks) : [];
  const price = !insight?.unavailable && !insight?.fallback ? comparableQuotes(offers,now)[0]?.krwPrice : undefined;
  const sourcePrices = insight?.result
    ? buildSourcePrices({
        offers, now,
        statuses: insight.result.statuses,
        query: product.query,
      })
    : [];
  const comparablePrices = getComparableSourcePrices(sourcePrices);
  const lowestPrice = comparablePrices.sort((left, right) => (left.price ?? 0) - (right.price ?? 0))[0];
  const aggregateStatus = sourcePrices.length ? getAggregatePriceStatus(sourcePrices) : "unavailable";
  const category = getCategoryBySlug(product.categorySlug);
  const timestamp = formatDisplayTimestamp(lowestPrice?.fetchedAt);

  return (
    <article className="surface-card favorite-insight-card">
      <div className="favorite-card-head">
        <div className="favorite-product-visual">
          <SafeProductImage src={imageUrl} alt={`${product.displayName} 이미지`} categorySlug={product.categorySlug} />
        </div>
        <div>
          <span className="chip is-soft">{category?.name ?? product.categorySlug}</span>
          <h2 className="card-title">{product.displayName}</h2>
          <p className="section-copy">{product.brand} · {product.volume}</p>
        </div>
        <FavoriteButton product={product} />
      </div>

      <div className="favorite-price-row">
        <div>
          <span className={`status-chip ${getPriceStatusTone(aggregateStatus)}`}>
            {!insight ? "가격 확인 중" : getPriceStatusLabel(aggregateStatus)}
          </span>
          <strong>{lowestPrice?.price ? formatKrw(lowestPrice.price) : "원본 확인 필요"}</strong>
          <small>
            {lowestPrice?.sourceName ? `${lowestPrice.sourceName} · ` : ""}
            {timestamp ? `가격 기준 시각: ${timestamp}` : "최근 확인 시각 없음"}
          </small>
        </div>
        <Link className="ghost-button" href={`/product/${product.slug}`}>
          예상 실결제가 계산
        </Link>
      </div>

      <PriceTarget product={product} price={price} list />
      <SourceStatusSummary sourcePrices={sourcePrices} />

      {insight?.unavailable || insight?.fallback ? <p className="form-message is-error">가격 상태를 불러오지 못했습니다. 원본 링크로 확인해 주세요.</p> : null}

      <div className="favorite-card-actions">
        <Link className="ghost-button" href={`/search?q=${encodeURIComponent(product.query)}`}>
          국내가도 비교
        </Link>
        {lowestPrice?.sourceUrl || lowestPrice?.searchUrl ? (
          <a
            className="ghost-button"
            href={(lowestPrice.sourceUrl || lowestPrice.searchUrl) ?? "#"}
            target="_blank"
            rel="noreferrer"
            onClick={() =>
              trackEvent("outbound_click_store", {
                store: lowestPrice.sourceId,
                product_slug: product.slug,
                price_krw: lowestPrice.price ?? 0,
                source_status: lowestPrice.status,
              })
            }
          >
            원본에서 확인
          </a>
        ) : null}
      </div>

    </article>
  );
}

function SourceStatusSummary({ sourcePrices }: { sourcePrices: SourcePrice[] }) {
  if (!sourcePrices.length) {
    return <p className="section-copy">면세점별 가격 확인 상태를 확인하는 중입니다.</p>;
  }

  return (
    <div className="source-status-mini-grid">
      {sourcePrices.map((sourcePrice) => {
        const store = getStoreById(sourcePrice.sourceId as StoreId);

        return (
          <span key={sourcePrice.sourceId} className={`status-chip ${getPriceStatusTone(sourcePrice.status)}`}>
            {store?.shortName ?? sourcePrice.sourceName}: {getPriceStatusLabel(sourcePrice.status)}
          </span>
        );
      })}
    </div>
  );
}

function EmptyFavoritesState({
  recentProducts,
  popularProducts,
  productImages,
}: FavoritesPageClientProps & {
  recentProducts: Product[];
}) {
  return (
    <article className="surface-card empty-favorites-state">
      <span className="eyebrow">Start Here</span>
      <h2 className="card-title">아직 관심상품이 없습니다.</h2>
      <p className="section-copy">
        인기 상품이나 최근 본 상품에서 관심상품을 추가하면 가격 기준 시각, 가격 확인 상태, 예상 실결제가 계산을
        빠르게 다시 확인할 수 있습니다.
      </p>

      <div className="chip-row">
        {brandLandings.slice(0, 6).map((brand) => (
          <Link key={brand.slug} className="chip is-soft" href={`/brand/${brand.slug}`}>
            {brand.nameKo} 면세 가격 비교
          </Link>
        ))}
        {categories.slice(0, 5).map((category) => (
          <Link key={category.slug} className="chip is-soft" href={`/category/${category.slug}`}>
            {category.name}
          </Link>
        ))}
      </div>

      <div className="compact-product-list">
        {[...recentProducts, ...popularProducts].slice(0, 8).map((product) => (
          <Link key={product.slug} className="compact-product-row" href={`/product/${product.slug}`}>
            <SafeProductImage src={productImages[product.id]} alt={`${product.displayName} 이미지`} categorySlug={product.categorySlug} />
            <span>
              <strong>{product.displayName}</strong>
              <small>{product.brand} · {product.volume}</small>
            </span>
          </Link>
        ))}
      </div>
    </article>
  );
}
