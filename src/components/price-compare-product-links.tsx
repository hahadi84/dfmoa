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
    const link = event.target.closest("a");
    const href = link?.getAttribute("href");
    const match = href?.match(/^\/(?:(?:en|ja|zh)\/)?product\/([a-z0-9-]+)\/?$/);
    if (!match) return;
    const section = !locale && !homePlacement && link?.closest<HTMLElement>("[data-compare-section], article[id], section[id]");
    const placement = homePlacement || (section && (section.dataset.compareSection || section.id));
    trackEvent("shopping_product_open", {
      language: locale ?? "ko", source_page: locale ? "home_recent_prices" : homePlacement ? "home" : "price_compare",
      ...(placement && { placement }),
      product_slug: match[1],
    });
  }}>{children}</div>;
}
