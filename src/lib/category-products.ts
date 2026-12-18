import type { Product } from "./site-data";
import type { BoardRow } from "./compare-board";

export type CatalogEntry = {
  product: Product;
  imageUrl?: string | null;
  example?: string;
  illustration?: string;
  officialCode?: string;
  ssgCode?: string;
};

export type CategoryProduct = CatalogEntry & { price?: BoardRow };

export function categoryTitle(product: Product) {
  return /^[A-Z0-9/-]+$/i.test(product.query) ? product.displayName : product.query;
}

// Membership comes from the catalog. The feed can add or remove prices, never products.
export function categoryRows(catalog: CatalogEntry[], prices: BoardRow[]): CategoryProduct[] {
  const byId = new Map(prices.map(price => [price.id, price]));
  return catalog.map<CategoryProduct>(item => {
    const price = byId.get(item.product.id);
    if (!price || price.slug !== item.product.slug) return item;
    return { ...item, price, imageUrl: price.image ?? item.imageUrl, example: price.image ? undefined : item.example };
  }).sort((a, b) => Number(!!b.price) - Number(!!a.price)
    || Number(!!b.imageUrl) - Number(!!a.imageUrl));
}
