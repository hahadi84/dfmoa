import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchPageClient } from "@/components/search-page-client";
import { searchModelPhotos } from "@/lib/catalog-photo";
import { products } from "@/lib/site-data";
import { readSearchObservations } from "@/lib/static-price-snapshots";

const initialTime = Date.now();

export const metadata: Metadata = {
  title: "면세가 비교",
  description: "공항면세점 공개가와 국내 판매가를 검색어 기준으로 비교합니다.",
  robots: {
    index: false,
    follow: true,
    googleBot: {
      index: false,
      follow: true,
    },
  },
};

export default function SearchPage() {
  const search = readSearchObservations();
  return (
    <Suspense fallback={null}>
      <SearchPageClient {...search} modelPhotos={searchModelPhotos(products, search.productImages)} initialTime={initialTime} />
    </Suspense>
  );
}
