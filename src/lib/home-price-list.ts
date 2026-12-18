import { products } from "@/lib/site-data";
import { readPriceSnapshotsByProductId } from "@/lib/static-price-snapshots";
import { comparisonData } from "@/lib/comparison-data";
import demand from "../../data/search-demand.json";

// The static shelf uses the same price and search rules as the daily comparison feed.
export function getHomePriceList() {
  const snapshots = Object.values(readPriceSnapshotsByProductId(products)).flatMap(item => item ? [item] : []);
  return comparisonData({ snapshots, demand });
}
