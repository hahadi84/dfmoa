"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "@/components/app-link";
import { trackEvent } from "@/lib/analytics";
import {
  addRecentProduct,
  FAVORITES_STORAGE_KEY,
  getRawStorageSnapshot,
  readFavoriteProducts,
  readRecentProducts,
  STORAGE_EVENT_NAME,
  toggleFavoriteProduct,
  type StoredRetentionProduct,
} from "@/lib/retention-storage";
import type { Product } from "@/lib/site-data";

function subscribeStorage(callback: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT_NAME, callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT_NAME, callback);
  };
}

export function useFavoriteProducts() {
  const snapshot = useSyncExternalStore(
    subscribeStorage,
    () => getRawStorageSnapshot(FAVORITES_STORAGE_KEY),
    () => "[]"
  );

  return useMemo(() => {
    return readFavoriteProducts(snapshot);
  }, [snapshot]);
}

export function useRecentProducts() {
  const snapshot = useSyncExternalStore(
    subscribeStorage,
    () => getRawStorageSnapshot("dfmoa:recent-products"),
    () => "[]"
  );

  return useMemo(() => {
    return readRecentProducts(snapshot);
  }, [snapshot]);
}

export function FavoriteButton({
  product,
  className = "",
  sourcePage = "product",
  labels,
}: {
  product: Product;
  className?: string;
  sourcePage?: string;
  labels?: { name: string; add: string; remove: string };
}) {
  const favorites = useFavoriteProducts();
  const isFavorite = favorites.some((item) => item.slug === product.slug);

  const action = labels && (isFavorite ? labels.remove : labels.add);
  return (
    <button
      type="button"
      className={`favorite-button ${isFavorite ? "is-active" : ""} ${className}`}
      aria-pressed={isFavorite}
      aria-label={labels ? `${action} · ${labels.name}` : `${product.displayName} 관심상품 ${isFavorite ? "해제" : "추가"}`}
      title={action ?? (isFavorite ? "관심상품 해제" : "관심상품으로 저장")}
      onClick={() => {
        const nextIsFavorite = toggleFavoriteProduct(product);
        trackEvent(nextIsFavorite ? "favorite_add" : "favorite_remove", {
          product_id: product.id,
          product_slug: product.slug,
          source_page: sourcePage,
        });
      }}
    >
      <svg
        aria-hidden="true"
        className="favorite-button-icon"
        focusable="false"
        viewBox="0 0 24 24"
      >
        <path d="m12 3.5 2.6 5.27 5.82.85-4.21 4.1.99 5.79L12 16.77l-5.2 2.74.99-5.79-4.21-4.1 5.82-.85L12 3.5Z" />
      </svg>
    </button>
  );
}

export function RecentProductsTracker({ product }: { product: Product }) {
  useEffect(() => {
    addRecentProduct(product);
  }, [product]);

  return null;
}

export function SavedProductsPanel({ products }: { products: Product[] }) {
  const favorites = useFavoriteProducts();
  const recentProducts = useRecentProducts();
  const catalog = useMemo(() => ({
    byId: new Map(products.map(product => [product.id, product])),
    bySlug: new Map(products.map(product => [product.slug, product])),
  }), [products]);

  function resolveSaved(items: StoredRetentionProduct[]) {
    const result = new Set<Product>();
    for (const item of items) {
      const product = catalog.bySlug.get(item.slug) ?? catalog.byId.get(item.productId);
      if (product) result.add(product);
      if (result.size === 3) break;
    }
    return Array.from(result);
  }
  const favoriteItems = resolveSaved(favorites);
  const recentItems = resolveSaved(recentProducts);

  if (!favoriteItems.length && !recentItems.length) {
    return null;
  }

  return (
    <aside className="home-history" aria-label="다시 확인할 상품">
      {favoriteItems.length > 0 && <SavedProductList title="관심상품" items={favoriteItems} />}
      {recentItems.length > 0 && <SavedProductList title="최근 본 상품" items={recentItems} />}
    </aside>
  );
}

function SavedProductList({
  title,
  items,
}: {
  title: "관심상품" | "최근 본 상품";
  items: Product[];
}) {
  return (
    <section>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.slug}>
            <Link href={`/product/${item.slug}`} onClick={() => trackEvent("shopping_product_open", {
              language: "ko",
              source_page: "home",
              placement: title === "관심상품" ? "favorites" : "recent_products",
              product_slug: item.slug,
            })}>{item.query}</Link>
          </li>
        ))}
      </ul>
      {title === "관심상품" && <Link href="/favorites">관심상품 전체 보기 →</Link>}
    </section>
  );
}
