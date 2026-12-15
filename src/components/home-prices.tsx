"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "@/components/app-link";
import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { usePriceCollections } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";
import { recentOffers } from "@/lib/recent-offers";
import { stores } from "@/lib/site-data";
import { market, marketStores } from "@/lib/international-copy";
import { productName, localizedProductPath } from "@/lib/international-products";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import { observationState } from "@/lib/observation-policy.mjs";
import { summarizeOffer, type LowestPriceSummary } from "@/lib/snapshot-summaries";

type HomePricesProps = { items: LowestPriceSummary[]; ranked: boolean; initialTime: number };

export function HomePrices({ items, ranked, initialTime }: HomePricesProps) {
  const ids = useMemo(() => items.map(item => item.product.id), [items]);
  const collections = usePriceCollections(ids);
  const now = useObservationClock(initialTime);
  return <HomePriceShelf {...{ items, ranked, collections, now }} />;
}

export function HomePriceShelf({ items, ranked, now, collections, locale }: Omit<HomePricesProps, "initialTime"> & {
  now: number; collections: ReturnType<typeof usePriceCollections>; locale?: ShoppingLocale;
}) {
  const [order, setOrder] = useState(ranked ? "popular" : "price");
  const t = locale && market[locale];
  const sorted = items.map(item => {
    const id = item.product.id;
    const collection = collections[id];
    const offers = collection?.result?.offers;
    const [offer] = offers ? recentOffers(id, offers, now) : [];
    const fallback = !offers && observationState(item.observedAt, now) === "recent" ? item : null;
    const imageUrl = collection?.result?.productImageUrl ?? item.imageUrl ?? offer?.imageUrl;
    const price = offer ? summarizeOffer(item.product, offer, imageUrl) : fallback;
    return { product: item.product, imageUrl, price, unavailable: collection?.unavailable };
  });
  if (order === "recent") {
    const time = (row: typeof sorted[number]) => row.price?.observedAt ? Date.parse(row.price.observedAt) : 0;
    sorted.sort((a, b) => time(b) - time(a));
  }
  if (order === "price") sorted.sort((a, b) => (a.price?.priceKrw ?? Number.MAX_VALUE) - (b.price?.priceKrw ?? Number.MAX_VALUE));

  return (
    <section className="home-section home-prices" aria-labelledby="home-prices-heading">
      <div className="home-section-head">
        <h2 id="home-prices-heading">{ranked ? t?.popular ?? "인기검색 상품 최근 가격" : t?.latest ?? "최근 확인한 면세 가격"}</h2>
        {items.length > 1 && <label className="home-price-sort">
          <span className="sr-only">{t?.sort ?? "상품 정렬"}</span>
          <select value={order} onChange={event => setOrder(event.target.value)}>
            {ranked && <option value="popular">{t?.rank ?? "인기순"}</option>}
            <option value="price">{t?.low ?? "낮은 가격순"}</option>
            <option value="recent">{t?.recent ?? "최근 확인순"}</option>
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>}
      </div>
      <PriceCompareProductLinks className="home-shelf" locale={locale} homePlacement="recent_prices">
        {sorted.map(({ product, imageUrl, price, unavailable }) => {
          const name = locale ? productName(product, locale) : product.query;
          const store = stores.find(row => row.shortName === price?.storeName);
          const label = locale && store ? marketStores(locale)[store.id].name.replace(/^(The )| Duty Free$/g, "") : price?.storeName;
          return (
            <article key={product.id}>
              <Link href={locale ? localizedProductPath(product, locale) : `/product/${product.slug}`}>
                <div className="home-shelf-art">
                  <SafeProductImage key={imageUrl} src={imageUrl} alt="" categorySlug={product.categorySlug} />
                </div>
                <h3>{name}</h3>
                {price ? <>
                  <strong>{price.priceLabel}</strong>
                  <p>{label} · <time dateTime={price.observedAt ?? undefined} title={`${price.timestamp} KST`}>{price.timestamp.slice(5)}{locale && " KST"}</time>{!locale && " 확인"}</p>
                </> : <strong className="home-price-empty">{t?.unavailable ?? "최근 확인가 없음"}</strong>}
                {unavailable && <p>{t?.failure ?? "최신 수집본 조회 실패"}</p>}
              </Link>
              <FavoriteButton product={product} sourcePage="home" labels={t && { name, add: t.add, remove: t.remove }} />
            </article>
          );
        })}
      </PriceCompareProductLinks>
    </section>
  );
}
