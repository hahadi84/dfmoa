import photos from "./category-photos.json";
import type { Product } from "./site-data";

type CatalogPhoto = { slug: string; image: string; title: string; code?: string; ssgCode?: string };
const references: Record<string, CatalogPhoto> = photos;

// Look up one reference on the server. Never infer a model from a similar name or volume.
export function getCatalogPhoto(product: Product) {
  const entry = references[product.id];
  return entry?.slug === product.slug ? entry : undefined;
}
