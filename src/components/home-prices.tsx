"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "@/components/app-link";
import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { usePriceCollections } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";
import { selectCollectedPrices, usesCollectedComparison } from "@/lib/price-display";
import { observationState } from "@/lib/observation-policy.mjs";
import { summarizeOffer, type LowestPriceSummary } from "@/lib/snapshot-summaries";

type HomePricesProps = { items: LowestPriceSummary[]; ranked: boolean; initialTime: number };

export function HomePrices({ items, ranked, initialTime }: HomePricesProps) {
  const [order, setOrder] = useState(ranked ? "popular" : "price");
  const ids = useMemo(() => items.map(item => item.product.id), [items]);
  const collections = usePriceCollections(ids);
  const now = useObservationClock(initialTime);
  const sorted = items.map(item => {
    const id = item.product.id;
    const collection = collections[id];
    const offers = collection?.result?.offers;
    const [offer] = !offers ? [] : usesCollectedComparison(id)
      ? selectCollectedPrices(id, offers, now)
      : offers.filter(row => observationState(row.observedAt, now) === "recent").sort((a, b) => a.krwPrice - b.krwPrice);
    const fallback = !offers && observationState(item.observedAt, now) === "recent" ? item : null;
    const price = offer ? summarizeOffer(item.product, offer) : fallback;
    return { product: item.product, imageUrl: offer?.imageUrl ?? item.imageUrl, price, unavailable: collection?.unavailable };
  });
  if (order === "recent") {
    const time = (row: typeof sorted[number]) => row.price?.observedAt ? Date.parse(row.price.observedAt) : 0;
    sorted.sort((a, b) => time(b) - time(a));
  }
  if (order === "price") sorted.sort((a, b) => (a.price?.priceKrw ?? Number.MAX_VALUE) - (b.price?.priceKrw ?? Number.MAX_VALUE));

  return (
    <section className="home-section home-prices" aria-labelledby="home-prices-heading">
      <div className="home-section-head">
        <h2 id="home-prices-heading">{ranked ? "인기검색 상품 최근 가격" : "최근 확인한 면세 가격"}</h2>
        {items.length > 1 && <label className="home-price-sort">
          <span className="sr-only">상품 정렬</span>
          <select value={order} onChange={event => setOrder(event.target.value)}>
            {ranked && <option value="popular">인기순</option>}
            <option value="price">낮은 가격순</option>
            <option value="recent">최근 확인순</option>
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>}
      </div>
      <PriceCompareProductLinks className="home-shelf" homePlacement="recent_prices">
        {sorted.map(({ product, imageUrl, price, unavailable }) => (
          <article key={product.id}>
            <Link href={`/product/${product.slug}`}>
              <div className="home-shelf-art">
                <SafeProductImage key={imageUrl} src={imageUrl} alt="" categorySlug={product.categorySlug} />
              </div>
              <h3>{product.query}</h3>
              {price ? <>
                <strong>{price.priceLabel}</strong>
                <p>{price.storeName} · <time dateTime={price.observedAt ?? undefined} title={`${price.timestamp} KST`}>{price.timestamp.slice(5)}</time> 확인</p>
              </> : <strong className="home-price-empty">최근 확인가 없음</strong>}
              {unavailable && <p>최신 수집본 조회 실패</p>}
            </Link>
            <FavoriteButton product={product} sourcePage="home" />
          </article>
        ))}
      </PriceCompareProductLinks>
    </section>
  );
}
