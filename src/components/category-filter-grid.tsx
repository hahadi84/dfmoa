"use client";

import { Suspense, useEffect, useMemo, useRef, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { FeaturedProductGrid } from "@/components/featured-product-grid";
import { trackEvent } from "@/lib/analytics";
import { categoryWhiskyIds, getWhiskyCategoryPrice, isListedCategoryProduct, type CategoryProduct } from "@/lib/category-products";
import { useCollectedPrices } from "./use-collected-prices";
import { useObservationClock } from "./use-observation-clock";

type CategoryFilterGridProps = {
  rows: CategoryProduct[];
  sortByObservationTime?: boolean;
};

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

export function LiquorCategoryGrid({ rows, initialTime }: { rows: CategoryProduct[]; initialTime: number }) {
  const now = useObservationClock(initialTime);
  const { ballantines, johnnieWalker, royalSalute } = categoryWhiskyIds;
  const collections = {
    [ballantines]: useCollectedPrices(ballantines),
    [johnnieWalker]: useCollectedPrices(johnnieWalker),
    [royalSalute]: useCollectedPrices(royalSalute),
  };
  const currentRows = rows.map(row => {
    if (!row.collectedOffers) return row;
    const collection = collections[row.product.id];
    const offers = collection?.result?.offers ?? row.collectedOffers;
    const price = getWhiskyCategoryPrice(row.product.id, offers, now);
    if (collection?.unavailable) price.text += " · 최신 수집본 조회 실패";
    return { ...row, price };
  });

  return (
    <Suspense fallback={<FeaturedProductGrid rows={currentRows} />}>
      <CategoryFilterGrid rows={currentRows} sortByObservationTime />
    </Suspense>
  );
}

export function CategoryFilterGrid({ rows, sortByObservationTime }: CategoryFilterGridProps) {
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

    if (sort === "recent" && sortByObservationTime) {
      const time = (row: CategoryProduct) => row.price.observedAt ? Date.parse(row.price.observedAt) : 0;
      return filtered.sort((left, right) => time(right) - time(left));
    }

    return filtered.sort(({ product: left }, { product: right }) => {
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
  }, [brand, rows, size, sort, sortByObservationTime]);
  const pricedCount = filteredProducts.filter(row => row.price.observedAt).length;
  const resultCount = filteredProducts.filter(isListedCategoryProduct).length;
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
        {isPending ? "필터 적용 중" : `관측 가격이 있는 상품 ${pricedCount}개`} · 결제 가격은 판매처에서 확인하세요.
      </p>
      <FeaturedProductGrid rows={filteredProducts} />
    </div>
  );
}
