import { products, type StoreId } from "@/lib/site-data";
import { readProductPriceSnapshot } from "@/lib/static-price-snapshots";
import { isInternationalOfferMatch } from "@/lib/international-offer-match";
import { ROYAL_SALUTE_SIGNATURE_SHILLA_ID } from "./product-offer-validation.mjs";
import { internationalProductIds, localizedMetadata } from "@/lib/international";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import { internationalWhiskies, whiskyPageText, type WhiskyLocale } from "./international-whisky";
import { travelerCopy } from "./traveler-locales";

export function getEnglishCatalog(ids: string[] = internationalProductIds) {
  return ids.map(id => {
    const product = products.find(product => product.id === id)!;
    const snapshot = readProductPriceSnapshot(id);
    const offers = internationalWhiskies[id] ? buildSearchResultFromSnapshot(product, snapshot).offers
      .filter(offer => id !== "p29" || (offer.storeId === "shilla" && offer.id === ROYAL_SALUTE_SIGNATURE_SHILLA_ID))
      .map(offer => ({
        storeId: offer.storeId, krw: offer.krwPrice, usd: offer.usdPrice || null,
        checkedAt: offer.observedAt ?? null, discountRate: offer.discountRate, regularUsd: offer.regularUsdPrice,
        listingTitle: offer.title, sourceUrl: offer.sourceUrl, imageUrl: offer.imageUrl ?? null,
      })) : Object.entries(snapshot?.sources ?? {}).flatMap(([storeId, source]) =>
      source.items.filter(item => isInternationalOfferMatch(product, item))
        .map(item => ({ storeId: storeId as StoreId, krw: Number(item.priceKrw), usd: Number(item.priceUsd) || null,
          checkedAt: item.fetchedAt ?? source.fetchedAt ?? snapshot?.fetchedAt ?? null,
          discountRate: item.discountRate, regularUsd: item.regularUsdPrice,
          listingTitle: item.title, sourceUrl: item.url || source.searchUrl || "", imageUrl: item.imageUrl || null }))
    ).sort((a,b) => a.krw - b.krw);
    return { id, slug: product.slug, name: product.displayName, brand: product.brand, category: product.categorySlug,
      volume: product.volume, offers };
  });
}
export type EnglishCatalogItem = ReturnType<typeof getEnglishCatalog>[number];

export function internationalProductMetadata(item: EnglishCatalogItem, locale: WhiskyLocale) {
  const whisky = whiskyPageText(item.id, locale);
  const title = whisky?.title ?? (locale === "en" ? `${item.name} Korea duty-free price` : `${item.name} ${travelerCopy[locale].detailSuffix}`);
  const description = whisky?.description ?? (locale === "en"
    ? `Check observed prices for ${item.name}, compare exact size and open official English retailer websites. Passport and international departure required.`
    : `${item.name} — ${travelerCopy[locale].notice}`);
  const path = `/product/${item.slug}`;
  return localizedMetadata(locale, title, description, "/" + locale + path, path);
}
