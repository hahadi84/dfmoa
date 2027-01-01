"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import Link from "@/components/app-link";
import { PriceCompareProductLinks } from "@/components/price-compare-product-links";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { useComparisonPrices } from "./use-comparison-prices";
import type { ComparisonData } from "@/lib/comparison-data";
import { homePriceItems } from "@/lib/compare-board";
import { formatKrw, getStoreById, products, type CategorySlug } from "@/lib/site-data";
import { market, marketStores } from "@/lib/international-copy";
import { productName, localizedProductPath } from "@/lib/international-products";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import { formatObservationTime } from "@/lib/observation-policy.mjs";

const byId = new Map(products.map(product => [product.id, product]));
const HomeData = createContext<ReturnType<typeof useComparisonPrices> | null>(null);

export function HomePriceProvider({ initial, children }: { initial: ComparisonData; children: ReactNode }) {
  const current = useComparisonPrices(initial);
  return <HomeData.Provider value={current}>{children}</HomeData.Provider>;
}

function useHomeData() {
  const data = useContext(HomeData);
  if (!data) throw new Error("Missing HomePriceProvider");
  return data;
}

export function HomeCategoryCount({ slug }: { slug: CategorySlug }) {
  const count = useHomeData().rows.filter(row => row.category === slug).length;
  const total = products.filter(product => product.categorySlug === slug).length;
  return <small><span>전체 {total}개</span> <span>가격 확인 {count}개</span></small>;
}

export function HomePriceShelf({ locale }: { locale?: ShoppingLocale }) {
  const { rows, demandAt, now, failed, ready } = useHomeData();
  const { items, ranked, mixed } = homePriceItems(rows, demandAt, now);
  const [selection, setSelection] = useState("popular");
  const order = !ranked && selection === "popular" ? "recent" : selection;
  const t = locale && market[locale];
  const heading = !ranked ? t?.latest ?? "최근 확인한 면세 가격" :
    mixed ? t?.mixed ?? "인기검색·최근 확인가" : t?.popular ?? "인기검색 상품 최근 가격";
  if (order === "recent") items.sort((a, b) => Date.parse(b.quotes[0].observedAt) - Date.parse(a.quotes[0].observedAt));
  if (order === "price") items.sort((a, b) => a.price - b.price);

  return (
    <section className="home-section home-prices" aria-labelledby="home-prices-heading">
      <div className="home-section-head">
        <h2 id="home-prices-heading">{heading}</h2>
        {items.length > 1 && <label className="home-price-sort">
          <span className="sr-only">{t?.sort ?? "상품 정렬"}</span>
          <select value={order} onChange={event => setSelection(event.target.value)}>
            {ranked && <option value="popular">{t?.rank ?? (mixed ? "인기검색 우선" : "인기순")}</option>}
            <option value="price">{t?.low ?? "낮은 가격순"}</option>
            <option value="recent">{t?.recent ?? "최근 확인순"}</option>
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>}
      </div>
      {failed && <p role="status">{t?.failure ?? "새 가격을 불러오지 못했습니다. 저장된 가격의 확인 시각을 참고하세요."}</p>}
      {!items.length && <p>{t?.unavailable ?? "최근 확인된 가격이 없습니다."}</p>}
      <PriceCompareProductLinks className="home-shelf" locale={locale} homePlacement="recent_prices">
        {items.map(item => {
          const product = byId.get(item.id)!;
          const name = locale ? productName(product, locale) :
            /^[A-Z0-9-]+$/i.test(product.query) ? product.displayName : product.query;
          const quote = item.quotes[0];
          const store = getStoreById(quote.storeId)!;
          const label = locale ? marketStores(locale)[store.id].name.replace(/^(The )| Duty Free$/g, "") : store.shortName;
          const timestamp = formatObservationTime(quote.observedAt);
          return (
            <article key={product.id}>
              <Link href={locale ? localizedProductPath(product, locale) : `/product/${product.slug}`}>
                <div className="home-shelf-art">
                  <SafeProductImage src={item.image} alt="" categorySlug={product.categorySlug} />
                </div>
                <h3>{name}</h3>
                <strong><span data-nosnippet="" hidden={!ready}>{formatKrw(quote.krwPrice)}</span></strong>
                <p>{label} · <time dateTime={quote.observedAt} title={`${timestamp} KST`}>{timestamp.slice(5)}{locale && " KST"}</time>{!locale && " 확인"}</p>
              </Link>
              <FavoriteButton product={product} sourcePage="home" labels={t && { name, add: t.add, remove: t.remove }} />
            </article>
          );
        })}
      </PriceCompareProductLinks>
    </section>
  );
}
