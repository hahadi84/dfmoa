import photos from "./category-photos.json";
import type { Product } from "./site-data";

type CatalogPhoto = { slug: string; image: string; title: string; code?: string; ssgCode?: string };
const references: Record<string, CatalogPhoto> = photos;

// Look up one reference on the server. Never infer a model from a similar name or volume.
export function getCatalogPhoto(product: Product) {
  const entry = references[product.id];
  return entry?.slug === product.slug ? entry : undefined;
}

// Search is exported once for every query. Keep examples separate from verified SKU images.
export function searchModelPhotos(products: Product[], productImages: Record<string, string>) {
  const examples: Record<string, Pick<CatalogPhoto, "image" | "title">> = {};
  for (const product of products) {
    if (productImages[product.id]) continue;
    const photo = getCatalogPhoto(product);
    if (photo) examples[product.id] = { image: photo.image, title: photo.title };
  }
  return examples;
}
