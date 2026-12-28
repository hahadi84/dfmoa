"use client";

import { useCallback, useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics";
import type { Product } from "@/lib/site-data";

const placements = ["exact_match", "strength_choice", "suggestion", "other_spec", "priced_alternative", "related"] as const;
const priceStates = ["choose_spec", "multiple", "single", "sold_out", "historical", "unavailable", "unmatched", "pending"] as const;
type Placement = typeof placements[number];
type PriceState = typeof priceStates[number];
type Match = "exact" | "variant" | "other";
type View = { query: string; price_state: PriceState; match_type: Match; navigating: boolean };
const arrivalKey = "dfmoa:search-detail";

// Keep a result's original classification even if a background refresh changes its prices.
// A visitor can select a product before the retailer stream finishes.
export function useSearchDetailLinks(query: string, resolved: boolean, product: Product | undefined,
  priceState: PriceState, match: Match) {
  const last = useRef<View | null>(null);
  const view = useCallback(() => {
    if (last.current?.query === query) return last.current;
    const state = !resolved && priceState === "unmatched" ? "pending" : priceState;
    last.current = { query, price_state: state, match_type: match, navigating: false };
    trackEvent("search_result_view", {
      source_page: "search", product_id: product?.id, product_slug: product?.slug,
      category: product?.categorySlug, price_state: state, match_type: match,
    });
    return last.current;
  }, [query, product, priceState, match, resolved]);

  useEffect(() => {
    if (last.current?.query !== query) last.current = null;
    if (resolved) view();
  }, [query, resolved, view]);

  return (target: Product, placement: Placement, priced: boolean) => ({
    href: `/product/${target.slug}`,
    onClick() {
      const { price_state, match_type } = view();
      trackEvent("shopping_product_open", {
        language: "ko", source_page: "search", placement, product_id: target.id, product_slug: target.slug,
        price_state, match_type, displayed_price: priced ? "yes" : "no",
      });
    },
    onNavigate() {
      // Only same-tab navigation can produce a confirmed arrival. No raw search term or user ID.
      const current = view();
      if (current.navigating || navigator.doNotTrack === "1" || typeof window.gtag !== "function") return;
      try {
        sessionStorage.setItem(arrivalKey, JSON.stringify({
          id: target.id, time: Date.now(), placement, priced,
          price_state: current.price_state, match_type: current.match_type,
        }));
        current.navigating = true;
      } catch { /* Navigation also works when browser storage is blocked. */ }
    },
  });
}

export type SearchDetailLink = ReturnType<typeof useSearchDetailLinks>;

export function recordSearchArrival(product: Product) {
  try {
    const raw = sessionStorage.getItem(arrivalKey);
    if (!raw) return;
    sessionStorage.removeItem(arrivalKey);
    const referrer = new URL(document.referrer);
    if (navigator.doNotTrack === "1" || referrer.origin !== location.origin || !/^\/search\/?$/.test(referrer.pathname)) return;
    const data = JSON.parse(raw);
    const age = Date.now() - data.time;
    if (data.id !== product.id || !(age >= 0 && age <= 90000) || !placements.includes(data.placement)
        || !priceStates.includes(data.price_state) || !["exact", "variant", "other"].includes(data.match_type)
        || typeof data.priced !== "boolean") return;
    trackEvent("search_detail_view", {
      source_page: "search", language: "ko", placement: data.placement, product_id: product.id,
      product_slug: product.slug, price_state: data.price_state, match_type: data.match_type,
      displayed_price: data.priced ? "yes" : "no",
    });
  } catch { /* No valid same-tab search referral. */ }
}
