"use client";

import { Suspense, useEffect, useMemo, useRef, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { FeaturedProductGrid } from "@/components/featured-product-grid";
import { trackEvent } from "@/lib/analytics";
import { categoryRows, type CatalogEntry, type CategoryProduct } from "@/lib/category-products";
import type { ComparisonData } from "@/lib/comparison-data";
import { useComparisonPrices } from "./use-comparison-prices";

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

export function CategoryGrid({ catalog, initial }: { catalog: CatalogEntry[]; initial: ComparisonData }) {
  const { rows: prices, failed, ready } = useComparisonPrices(initial);
  const rows = useMemo(() => categoryRows(catalog, prices), [catalog, prices]);
  return <div style={{ display: "contents" }} data-wait-for-clock={ready ? undefined : ""}>
    {failed && <p role="alert">최신 가격을 불러오지 못했습니다. 상품별 확인 시각을 참고하세요.</p>}
    <Suspense fallback={<FeaturedProductGrid rows={rows} />}>
      <CategoryFilterGrid rows={rows} />
    </Suspense>
  </div>;
}

function CategoryFilterGrid({ rows }: { rows: CategoryProduct[] }) {
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const brand = searchParams.get("brand") ?? "";
  const size = searchParams.get("size") ?? "";
  const sort = searchParams.get("sort") ?? "popular";
  const brands = useMemo(() => unique(rows.map(({ product }) => product.brand)), [rows]);
  const sizes = useMemo(() => unique(rows.map(({ product }) => product.volume)), [rows]);
  const filteredProducts = useMemo(() => {
    const filtered = rows.filter(({ product }) => {
      if (brand && product.brand !== brand) {
        return false;
      }

      if (size && product.volume !== size) {
        return false;
      }

      return true;
    });

    if (sort === "recent") {
      const time = (row: CategoryProduct) => row.price ? Date.parse(row.price.quotes[0].observedAt) : 0;
      return filtered.sort((left, right) => time(right) - time(left));
    }

    return filtered.sort(({ product: left }, { product: right }) => {
      if (sort === "brand") {
        return left.brand.localeCompare(right.brand);
      }

      if (sort === "name") {
        return left.displayName.localeCompare(right.displayName);
      }

      return 0;
    });
  }, [brand, rows, size, sort]);
  const pricedCount = filteredProducts.filter(row => row.price).length;
  const resultCount = filteredProducts.length;
  const pendingEvent = useRef<{ query: string; key: string; hasValue: boolean } | null>(null);
  const query = searchParams.toString();

  useEffect(() => {
    const event = pendingEvent.current;
    if (!event || event.query !== query || isPending) return;
    pendingEvent.current = null;
    trackEvent("category_filter_apply", {
      filter_key: event.key,
      has_value: event.hasValue,
      result_count: resultCount,
    });
  }, [query, resultCount, isPending]);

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
      <details className="category-filter-panel">
        <summary>필터와 정렬
          <span>{[brand, size, sort === "recent" ? "최근 가격 확인순" : sort === "brand" ? "브랜드명순" : sort === "name" ? "상품명순" : ""].filter(Boolean).join(" · ")}</span>
        </summary>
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
              <option value="popular">가격 확인 상품 우선</option>
              <option value="recent">최근 가격 확인순</option>
              <option value="brand">브랜드명순</option>
              <option value="name">상품명순</option>
            </select>
          </label>
          <button type="button" className="ghost-button" onClick={resetFilters}>
            초기화
          </button>
        </div>
      </details>

      <p className="section-copy" role="status">
        {isPending ? "필터 적용 중" : `${brand || size ? "검색 결과" : "전체"} ${resultCount}개 · 가격 확인 ${pricedCount}개`}
      </p>
      {resultCount ? <FeaturedProductGrid rows={filteredProducts} /> : (
        <div className="surface-card">
          <p>{rows.length ? "이 조건에 맞는 상품이 없습니다." : "등록된 상품이 없습니다."}</p>
          {rows.length > 0 && <button type="button" className="ghost-button" onClick={resetFilters}>모든 상품 보기</button>}
        </div>
      )}
    </div>
  );
}
