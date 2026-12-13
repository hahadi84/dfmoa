"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";

export function PriceCompareProductLinks({ children, homePlacement, className, locale }: {
  children: ReactNode;
  homePlacement?: "search" | "hero" | "recent_prices";
  className?: string;
  locale?: "en" | "ja" | "zh";
}) {
  return <div className={className} onClick={event => {
    if (!(event.target instanceof Element)) return;
    const href = event.target.closest("a")?.getAttribute("href");
    const match = href?.match(/^\/(?:(?:en|ja|zh)\/)?product\/([a-z0-9-]+)\/?$/);
    if (!match) return;
    trackEvent("shopping_product_open", {
      language: locale ?? "ko", source_page: locale ? "home_recent_prices" : homePlacement ? "home" : "price_compare",
      ...(homePlacement && { placement: homePlacement }),
      product_slug: match[1],
    });
  }}>{children}</div>;
}
