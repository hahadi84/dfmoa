import { notFound } from "next/navigation";
import { products } from "@/lib/site-data";
import { readProductPriceSnapshot } from "@/lib/static-price-snapshots";
import { productName } from "./international-products";
import { recentOffers } from "./recent-offers";
import { internationalProductIds, localizedMetadata } from "@/lib/international";
import { buildSearchResultFromSnapshot } from "./price-snapshot-view";
import { whiskyPageText, type WhiskyLocale } from "./international-whisky";
import { travelerCopy } from "./traveler-locales";

export function getEnglishCatalog(ids: string[] = internationalProductIds) {
  const buildTimestamp = Date.now();
  return ids.map(id => {
    const product = products.find(product => product.id === id)!;
    const snapshot = readProductPriceSnapshot(id);
    const result = buildSearchResultFromSnapshot(product, snapshot);
    const offers = recentOffers(product.id, result.offers, buildTimestamp);
    return { id, buildTimestamp, slug: product.slug, name: productName(product, "en"), brand: product.brand, category: product.categorySlug,
      volume: product.volume, productImageUrl: result.productImageUrl, offers };
  });
}
export type EnglishCatalogItem = ReturnType<typeof getEnglishCatalog>[number];

export function internationalProductMetadata(item: EnglishCatalogItem, locale: WhiskyLocale) {
  const name = productName({ id: item.id, displayName: item.name }, locale);
  const whisky = whiskyPageText(item.id, locale);
  const title = whisky?.title ?? (locale === "en" ? `${name} Korea duty-free price` : `${name} ${travelerCopy[locale].detailSuffix}`);
  const description = whisky?.description ?? (locale === "en"
    ? `Check observed prices for ${name}, compare exact size and open official English retailer websites. Passport and international departure required.`
    : `${name} — ${travelerCopy[locale].notice}`);
  const path = `/product/${item.slug}`;
  return localizedMetadata(locale, title, description, "/" + locale + path, path);
}

const translated = products.filter(product => internationalProductIds.includes(product.id));

export function translatedProductParams() {
  return translated.map(({ slug }) => ({ slug }));
}

export async function readTranslatedProduct(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  const product = translated.find(entry => entry.slug === slug);
  if (!product) notFound();
  return getEnglishCatalog([product.id])[0];
}
