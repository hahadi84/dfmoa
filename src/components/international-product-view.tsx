"use client";

import type { ReactNode } from "react";
import { FavoriteButton, RecentProductsTracker } from "./product-actions";
import { SafeProductImage } from "./product-image";
import { InternationalRetailerLink } from "./international-retailer-link";
import { TravelerRetailerLink } from "./traveler-tools";
import { InternationalWhiskyProduct } from "./international-whisky-product";
import { InternationalPrices, PriceTime } from "./international-prices";
import { CheckoutComparison } from "./checkout-comparison";
import { useCollectedPrices } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";
import { market, marketStores } from "@/lib/international-copy";
import { internationalWhiskies } from "@/lib/international-whisky";
import { getPriceDisplay } from "@/lib/price-display";
import { recentOffers } from "@/lib/recent-offers";
import { stores, formatKrw, type Product } from "@/lib/site-data";
import { productName } from "@/lib/international-products";
import { travelerCopy } from "@/lib/traveler-locales";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import type { EnglishCatalogItem } from "@/lib/international-catalog";

export function InternationalProductView({ product, item, title, specification, locale, initialTime, children }: {
  product: Product; item: EnglishCatalogItem; title: string; specification?: string;
  locale: ShoppingLocale; initialTime: number; children: ReactNode;
}) {
  const t = market[locale];
  const now = useObservationClock(initialTime);
  const collection = useCollectedPrices(product.id);
  const offers = recentOffers(product.id, collection?.result?.offers ?? item.offers, now, collection?.checks);
  const { representative, storeCount } = getPriceDisplay(offers);
  const image = collection?.result?.productImageUrl ?? item.productImageUrl ?? representative?.imageUrl;
  const seller = representative && marketStores(locale)[representative.storeId];
  const favorite = <FavoriteButton product={product} labels={{ name: title, add: t.add, remove: t.remove }}/>;
  const copy = locale === "en" ? {
    retailers: "Official stores", retailerNote: "Search for the same product and size on each retailer’s site. Missing prices do not indicate stock status.",
  } : travelerCopy[locale];

  return <div className="detail-grid intl-detail">
    <RecentProductsTracker product={product}/>
    <div>
      <div className="product-heading">
        <SafeProductImage key={image} src={image} alt="" categorySlug={item.category} className="intl-mobile-art"/>
        <h1 className="page-title">{title}</h1>{favorite}
      </div>
      {locale !== "en" && productName(product, locale) !== item.name && <p className="intl-original" lang="en">{item.name}</p>}
      {specification && <p className="page-description">{specification}</p>}
      {children}
      <CheckoutComparison key={product.slug} slug={product.slug} volume={product.volume} hasPrice={offers.length > 0} locale={locale} />
      <InternationalPrices detail locale={locale} slug={item.slug} offers={offers} unavailable={collection?.unavailable}/>
      {internationalWhiskies[item.id] && <InternationalWhiskyProduct item={{ ...item, offers }} locale={locale}/>}
      <details className="surface-card intl-stores">
        <summary>{copy.retailers}</summary>
        <p>{copy.retailerNote}</p>
        <ul>{stores.map(({id}) => {
          const offer = offers.find(row => row.storeId === id);
          return <li key={id}>{locale === "en"
            ? <InternationalRetailerLink storeId={id} slug={item.slug} price={offer?.krwPrice}/>
            : <TravelerRetailerLink locale={locale} storeId={id} slug={item.slug} price={offer?.krwPrice}/>}
            {offers.filter(row => row.storeId === id).map(row =>
              <p key={row.id}><a href={row.sourceUrl} target="_blank" rel="noreferrer" lang={/[가-힣]/.test(row.title) ? "ko" : "en"}>{row.title}</a>
                {" · "}{formatKrw(row.krwPrice)} · <PriceTime offer={row}/>
              </p>)}
          </li>;
        })}</ul>
      </details>
    </div>
    <aside className="sticky-panel"><div className="meta-panel">
      <div className="detail-product-visual"><SafeProductImage key={image} src={image} alt={item.name} categorySlug={item.category}/></div>
      <div className="meta-action-row"><strong>{storeCount > 1 ? t.lowest : t.observed}</strong>{favorite}</div>
      {representative ? <>
        <strong className="intl-amount">{formatKrw(representative.krwPrice)}</strong>
        <p className="price-subtle">{seller.name} · <PriceTime offer={representative}/></p>
      </> : <p>{t.unavailable}</p>}
      <a className="button" href="#public-prices">{t.current}</a>
    </div></aside>
  </div>;
}
