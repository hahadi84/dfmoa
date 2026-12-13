import "@/app/airport-home.css";
import { getHomePriceList } from "@/lib/home-price-list";
import { getEnglishCatalog } from "@/lib/international-catalog";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import { InternationalCatalog } from "./international-catalog";

export function LocalizedProductFinder({ locale }: { locale: ShoppingLocale }) {
  const { lowestPriceItems, hasRankedPrices, buildTimestamp } = getHomePriceList();
  return <InternationalCatalog locale={locale} items={getEnglishCatalog()} shelf={lowestPriceItems}
    ranked={hasRankedPrices} initialTime={buildTimestamp}/>;
}
