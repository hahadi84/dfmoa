"use client";

import { useEffect, useRef, useState } from "react";
import { market, marketStores } from "@/lib/international-copy";
import type { EnglishCatalogItem } from "@/lib/international-catalog";
import { getPriceDisplay } from "@/lib/price-display";
import { recentOffers } from "@/lib/recent-offers";
import { shoppingCopy, type ShoppingLocale } from "@/lib/shopping-guides";
import { formatKrw } from "@/lib/site-data";
import { useCollectedPrices } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";
import { PriceTime } from "./international-prices";

type GuideProps = { item: EnglishCatalogItem; locale: ShoppingLocale };

function useGuideOffers<T extends HTMLElement>(item: EnglishCatalogItem) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {rootMargin: "180px"});
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const collection = useCollectedPrices(visible ? item.id : undefined);
  const now = useObservationClock(item.buildTimestamp);
  return { ref, offers: recentOffers(item.id, collection?.result?.offers ?? item.offers, now, collection?.checks), failed: collection?.unavailable };
}

export function GuidePrice({ item, locale, fallback, label }: GuideProps & { fallback: string; label: string }) {
  const { ref, offers, failed } = useGuideOffers<HTMLDivElement>(item);
  const { representative: offer } = getPriceDisplay(offers);
  const t = shoppingCopy[locale];
  return <div ref={ref}>
    {offer ? <>
      <p>{label} · {marketStores(locale)[offer.storeId].name} · <span data-nosnippet="">{formatKrw(offer.krwPrice)}</span> · <PriceTime offer={offer}/></p>
      <p>{offer.discountRate != null && <>{t.discount} {offer.discountRate}% · </>}{t.dutyTerms} <a href={offer.sourceUrl}>{t.source}</a></p>
    </> : <p>{fallback}</p>}
    {failed && <p role="status">{market[locale].failure}</p>}
  </div>;
}

export function GuidePriceRows({ item, locale }: GuideProps) {
  const { ref, offers, failed } = useGuideOffers<HTMLTableSectionElement>(item);
  const t = shoppingCopy[locale];
  return <tbody ref={ref}>
    {offers.map(offer => <tr key={offer.id}>
      <th scope="row">{marketStores(locale)[offer.storeId].name}<small lang="ko">{offer.title}</small></th>
      <td><span data-nosnippet="">{formatKrw(offer.krwPrice)}</span><small><PriceTime offer={offer}/></small></td>
      <td>{offer.discountRate != null && <strong>{t.discount} {offer.discountRate}% </strong>}
        {offer.regularUsdPrice && offer.usdPrice ? <small>USD {offer.regularUsdPrice} → {offer.usdPrice}</small> : null}
        {t.dutyTerms} <a href={offer.sourceUrl}>{t.source}</a></td>
    </tr>)}
    {!offers.length && <tr><td colSpan={3}>{t.missing}</td></tr>}
    {failed && <tr><td colSpan={3}>{market[locale].failure}</td></tr>}
  </tbody>;
}
