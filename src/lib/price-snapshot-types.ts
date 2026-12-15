import type { CategorySlug, StoreId } from "@/lib/site-data";

export type SnapshotPriceItem = {
  id?: string;
  title: string;
  brand: string;
  priceKrw?: number | null;
  priceUsd?: number | null;
  regularUsdPrice?: number | null;
  priceBasis?: "guest";
  priceEvidenceUrl?: string;
  manufacturerRef?: string;
  observationMethod?: "official_page_review";
  conditionalPriceUsd?: number;
  conditionalPriceKrw?: number;
  discountRate?: number | null;
  url?: string | null;
  imageUrl?: string | null;
  matchScore?: number | null;
  fetchedAt?: string | null;
};

export type SnapshotSourceRecord = {
  store: StoreId | string;
  status: "ok" | "error" | "disabled_by_policy";
  source_status?: "ok" | "error" | "disabled_by_policy";
  searchUrl?: string | null;
  fetchedAt?: string | null;
  matched_via?: "original" | "alias_en" | "alias_nospace" | "product_detail" | "model_reference" | null;
  lastCheckedAt?: string;
  queryAttempted?: boolean;
  httpStatus?: number;
  attempted_queries?: string[];
  items: SnapshotPriceItem[];
  error?: string | null;
};

export type ProductPriceSnapshot = {
  productId: string;
  productSlug: string;
  /** Display only. Never use this as a price or stock observation. */
  productImage?: Pick<SnapshotPriceItem, "brand" | "title" | "manufacturerRef" | "priceEvidenceUrl"> & {
    storeId: StoreId;
    id: string;
    imageUrl: string;
  };
  categorySlug: CategorySlug;
  query: string;
  fetchedAt?: string | null;
  updatedAtLabel?: string | null;
  sources: Record<string, SnapshotSourceRecord>;
};
