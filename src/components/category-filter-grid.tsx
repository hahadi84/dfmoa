"use client";

import { useEffect, useMemo, useRef, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { FeaturedProductGrid } from "@/components/featured-product-grid";
import { trackEvent } from "@/lib/analytics";
import { getSnapshotBestItem } from "@/lib/price-snapshot-view";
import { hasSnapshotPrice } from "@/lib/snapshot-summaries";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";
import type { Product } from "@/lib/site-data";

type CategoryFilterGridProps = {
  priceSnapshotsByProductId: Record<string, ProductPriceSnapshot | null>;
  products: Product[];
  sortByObservationTime: boolean;
};

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

export function CategoryFilterGrid({ priceSnapshotsByProductId, products, sortByObservationTime }: CategoryFilterGridProps) {

  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const brand = searchParams.get("brand") ?? "";
  const size = searchParams.get("size") ?? "";
  const sort = searchParams.get("sort") ?? "popular";
  const brands = useMemo(() => unique(products.map((product) => product.brand)), [products]);
  const sizes = useMemo(() => unique(products.map((product) => product.volume)), [products]);
  const filteredProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      if (brand && product.brand !== brand) {
        return false;
      }

      if (size && product.volume !== size) {
        return false;
      }

      return true;
    });

    if (sort === "recent" && sortByObservationTime) {
      return filtered.map(product => {
        const price = getSnapshotBestItem(priceSnapshotsByProductId[product.id]);
        return { product, time: price?.observedAt ? Date.parse(price.observedAt) : 0 };
      }).sort((left, right) => right.time - left.time).map(entry => entry.product);
    }

    return [...filtered].sort((left, right) => {
      if (sort === "brand") {
        return left.brand.localeCompare(right.brand);
      }

      if (sort === "name") {
        return left.displayName.localeCompare(right.displayName);
      }

      if (sort === "recent") {
        return right.id.localeCompare(left.id);
      }

      return 0;
    });
  }, [brand, products, size, sort, sortByObservationTime, priceSnapshotsByProductId]);
  const pricedCount = filteredProducts.filter((product) => hasSnapshotPrice(priceSnapshotsByProductId[product.id])).length;
  const pendingEvent = useRef<{ query: string; key: string; hasValue: boolean } | null>(null);
  const query = searchParams.toString();

  useEffect(() => {
    const event = pendingEvent.current;
    if (!event || event.query !== query || isPending) return;
    pendingEvent.current = null;
    trackEvent("category_filter_apply", {
      filter_key: event.key,
      has_value: event.hasValue,
      result_count: pricedCount,
    });
  }, [query, pricedCount, isPending]);

  function updateFilter(key: "brand" | "size" | "sort", value: string) {
    const next = new URLSearchParams(searchParams.toString());

    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }

    applyFilters(next, key, Boolean(value));
  }

  function resetFilters() {
    const next = new URLSearchParams(query);
    for (const key of ["brand", "size", "sort"]) next.delete(key);
    applyFilters(next, "reset", false);
  }

  function applyFilters(next: URLSearchParams, key: string, hasValue: boolean) {
    const nextQuery = next.toString();
    if (nextQuery === query) return;
    pendingEvent.current = { query: nextQuery, key, hasValue };
    startTransition(() => {
      window.history.replaceState(null, "", `?${nextQuery}`);
    });
  }

  return (
    <div className="category-filter-block">
      <details className="category-filter-panel" open>
        <summary>필터와 정렬</summary>
        <div className="category-filter-grid">
          <label>
            브랜드
            <select value={brand} onChange={(event) => updateFilter("brand", event.target.value)}>
              <option value="">전체 브랜드</option>
              {brands.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label>
            용량/옵션
            <select value={size} onChange={(event) => updateFilter("size", event.target.value)}>
              <option value="">전체 용량</option>
              {sizes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label>
            정렬
            <select value={sort} onChange={(event) => updateFilter("sort", event.target.value)}>
              <option value="popular">인기순</option>
              <option value="recent">{sortByObservationTime ? "최근 가격 확인순" : "최근 업데이트순"}</option>
              <option value="brand">브랜드명순</option>
              <option value="name">상품명순</option>
            </select>
          </label>
          <button type="button" className="ghost-button" onClick={resetFilters}>
            초기화
          </button>
        </div>
      </details>

      <p className="section-copy">
        {isPending ? "필터 적용 중" : `관측 가격이 있는 상품 ${pricedCount}개`} · 매주 공개된 관측값이며 현재 결제 가격은 판매처에서 확인하세요.
      </p>
      <FeaturedProductGrid products={filteredProducts} priceSnapshotsByProductId={priceSnapshotsByProductId} />
    </div>
  );
}
