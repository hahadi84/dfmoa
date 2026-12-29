import { SITE_OPERATOR } from "@/lib/site-operator";
import { analyticsPageFields } from "./analytics-bootstrap";

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? SITE_OPERATOR.analyticsMeasurementId;

export type AnalyticsEventName =
  | "flight_airline_open"
  | "flight_event_open"
  | "flight_compare_complete"
  | "outbound_click_store"
  | "outbound_dutyfree_click"
  | "favorite_add"
  | "favorite_remove"
  | "price_alert_submit"
  | "yen_conversion_complete"
  | "effective_price_calculate"
  | "weekly_report_subscribe"
  | "newsletter_subscribe_submit"
  | "search_submit"
  | "search_result_view"
  | "search_detail_view"
  | "search_suggestion_select"
  | "category_filter_apply"
  | "shopping_address_copy"
  | "shopping_product_open"
  | "related_products_view"
  | "shopping_compare_open"
  | "shopping_pickup_open"
  | "shopping_pickup_view"
  | "shopping_catalog_view"
  | "shopping_catalog_open"
  | "shopping_map_open"
  | "shopping_store_guide_open"
  | "shopping_branch_open"
  | "web_vital";

type AnalyticsValue = string | number | boolean | null | undefined;

export type GAEvent =
  | {
      name: "outbound_click_store";
      params: {
        store: "shilla" | "lotte" | "shinsegae" | "hyundai";
        product_slug: string;
        price_krw: number;
        source_status: string;
      };
    }
  | { name: "favorite_add"; params: { product_slug: string; source_page: string } }
  | { name: "favorite_remove"; params: { product_slug: string; source_page: string } }
  | {
      name: "price_alert_submit";
      params: {
        product_slug: string;
        threshold_krw: number;
        trigger_mode: "public_price" | "estimated_price";
      };
    }
  | { name: "weekly_report_subscribe"; params: { source_page: string; ad_consent: boolean } }
  | { name: "search_submit"; params: { product_id?: string; product_slug?: string; results_count?: number } };

declare global {
  interface Window {
    __dfmoaPageViewLocation?: string;
    __dfmoaHomeExplore?: (href: string) => void;
    dataLayer?: unknown[];
    gtag?: (
      command: "config" | "event" | "js",
      targetIdOrEventName: string | Date,
      params?: Record<string, AnalyticsValue>
    ) => void;
  }
}

const BLOCKED_PARAM_KEYS = new Set(["email", "phone", "token", "unsubscribe_token", "url", "href", "user_id", "q", "query", "search_term", "keyword", "search_query"]);

function sanitizeParams(params: Record<string, AnalyticsValue>) {
  return Object.fromEntries(
    Object.entries(params).filter(([key, value]) => {
      if (BLOCKED_PARAM_KEYS.has(key.toLowerCase())) {
        return false;
      }

      if (typeof value === "string" && value.includes("@")) {
        return false;
      }

      return true;
    })
  );
}

function shouldUseDebugMode() {
  if (typeof window === "undefined") {
    return false;
  }

  return new URLSearchParams(window.location.search).get("debug_mode") === "1";
}

export function trackEvent(eventName: AnalyticsEventName, params: Record<string, AnalyticsValue> = {}) {
  if (!GA_MEASUREMENT_ID || typeof window === "undefined" || typeof window.gtag !== "function") {
    return;
  }

  window.gtag("event", eventName, {
    ...sanitizeParams(params),
    ...analyticsPageFields(),
    send_to: GA_MEASUREMENT_ID,
    ...(shouldUseDebugMode() ? { debug_mode: true } : {}),
  });
}

export type WebVitalMetric = {
  name: "LCP" | "INP" | "CLS" | "FCP" | "TTFB";
  value: number;
  rating?: "good" | "needs-improvement" | "poor";
  pageType?: string;
};

export function trackWebVital(metric: WebVitalMetric) {
  trackEvent("web_vital", {
    metric_name: metric.name,
    metric_value: Math.round(metric.value * 100) / 100,
    metric_rating: metric.rating,
    page_type: metric.pageType,
  });
}
