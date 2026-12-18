import "@/app/airport-home.css";
import { getHomePriceList } from "@/lib/home-price-list";
import { getEnglishCatalog } from "@/lib/international-catalog";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import { InternationalCatalog } from "./international-catalog";

export function LocalizedProductFinder({ locale }: { locale: ShoppingLocale }) {
  return <InternationalCatalog locale={locale} items={getEnglishCatalog()} initial={getHomePriceList()}/>;
}
