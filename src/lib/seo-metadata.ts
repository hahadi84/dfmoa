import { pilotBottle } from "./whisky-pilot.mjs";
import type { Metadata } from "next";
import { internationalProductIds, productLanguagePaths } from "@/lib/international";
import { getSnapshotBestItem, formatSnapshotTimestamp } from "@/lib/price-snapshot-view";
import { SITE_OPERATOR } from "@/lib/site-operator";
import { formatKrw, getStoreById, type Category, type Product } from "@/lib/site-data";
import type { ProductPriceSnapshot } from "@/lib/price-snapshot-types";

export const SITE_URL = SITE_OPERATOR.serviceUrl;
export const DEFAULT_OG_IMAGE = "/og/default.png";
export const HOME_OG_IMAGE = "/og/home.png";

type SeoImage = {
  path: string;
  alt: string;
};

type BuildMetadataInput = {
  title: string;
  description: string;
  path: string;
  image: SeoImage;
  type?: "website" | "article";
};

export function absoluteSiteUrl(path: string) {
  if (path.startsWith("https://") || path.startsWith("http://")) {
    return path;
  }

  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function buildSeoMetadata({
  title,
  description,
  path,
  image,
  type = "website",
}: BuildMetadataInput): Metadata {
  const url = absoluteSiteUrl(path);
  const imageUrl = absoluteSiteUrl(image.path);

  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_OPERATOR.siteName,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: image.alt }],
      locale: "ko_KR",
      type,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export function getProductSeoSummary(product: Product, snapshot?: ProductPriceSnapshot | null) {
  const best = getSnapshotBestItem(snapshot);
  if (product.id === "p17") {
    return {
      title: "에스티로더 갈색병 100ml 면세 가격과 회원 할인 조건",
      description: product.summary,
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }
  if (product.id === "p20") {
    return {
      title: "키엘 수분크림 125ml 단품 면세 가격과 리필 구별법",
      description: product.summary,
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }
  if (product.id === "p116" || product.id === "p9") {
    return {
      title: product.id === "p116"
        ? "딥티크 도손 EDP 75ml 면세 가격과 단품 품번"
        : "딥티크 도손 EDT 75ml 면세 가격과 EDP 구별법",
      description: product.summary,
      imagePath: product.id === "p116" ? "/og/category/perfume.png" : `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }

  if (product.slug === "ballantines-21-700ml") {
    return {
      title: "발렌타인 21년산 면세점 가격 비교 · 700ml 일반판",
      description: "발렌타인 21년 700ml 일반판 한 병의 온라인 면세점 표시가와 제주항공 기내면세 카탈로그 가격을 비교하세요. 판매처별 확인 시각과 출국일·탑승편 수령 조건을 함께 안내합니다.",
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }

  if (product.slug === "royal-salute-21-700ml") {
    return {
      title: `${product.query} 면세 가격 · 롯데 온라인과 제주항공 기내 비교`,
      description: product.summary,
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }

  if (pilotBottle(product.id)) {
    return {
      title: `${product.query} 면세점 가격 비교`,
      description: `${product.query} 한 병의 면세점별 정기 수집 확인가와 확인 시각을 확인하세요. 두 곳 이상의 가격을 비교할 수 있을 때 원화 차액을 표시합니다.`,
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: Boolean(best),
    };
  }

  if (!best) {
    return {
      title: `${product.query} 면세점 가격 · 공식 판매처 확인`,
      description: `${product.query}의 면세 가격을 확인할 수 있는 공식 판매처 링크와 구매 전 확인 사항을 정리했습니다. 현재 공개 가격이 없어 판매처에서 용량·재고·최종 결제액을 확인하세요.`,
      imagePath: `/og/product/${product.slug}.png`,
      hasPrice: false,
    };
  }

  const store = getStoreById(best.sourceId);
  const priceKrw = Number(best.item.priceKrw ?? 0);
  const fetchedAt = best.observedAt;
  const dateLabel = formatSnapshotTimestamp(fetchedAt).slice(0, 10) || "최근";
  const storeName = store?.shortName ?? best.sourceId;

  return {
    title: `${product.query} 면세점 가격 비교`,
    description: `${product.query} 면세 공개가 ${formatKrw(priceKrw)} (${storeName}, ${dateLabel} 확인). 면세점별 공식 링크와 할인 조건을 비교하고, 재고와 최종 결제액은 판매처에서 확인하세요.`,
    imagePath: `/og/product/${product.slug}.png`,
    hasPrice: true,
  };
}

export function buildProductMetadata(product: Product, snapshot?: ProductPriceSnapshot | null) {
  const seo = getProductSeoSummary(product, snapshot);

  const metadata = buildSeoMetadata({
    title: product.slug === "estee-lauder-anr-100ml" && seo.hasPrice
      ? `${product.query} 면세점 가격 비교 · 단품 기준`
      : seo.title,
    description: seo.description,
    path: `/product/${product.slug}`,
    image: {
      path: seo.imagePath,
      alt: `${product.displayName} 면세 가격 비교`,
    },
  });
  if (internationalProductIds.includes(product.id)) {
    const path = `/product/${product.slug}`;
    metadata.alternates = { canonical: path, languages: productLanguagePaths(path) };
  }
  return metadata;
}

export function buildCategoryMetadata(category: Category) {
  const brandText = category.keywords.slice(0, 3).join(" · ");

  return buildSeoMetadata({
    title: `${category.name} 면세 가격 비교 · ${brandText} 등 대표 상품`,
    description: `${category.name} 대표 상품의 면세 공개가, 국내가 참고 비교, 대표 브랜드, 수령 공항과 혜택 확인 포인트를 한 번에 정리합니다.`,
    path: `/category/${category.slug}`,
    image: {
      path: `/og/category/${category.slug}.png`,
      alt: `${category.name} 면세 가격 비교`,
    },
  });
}

export function buildBrandMetadata({
  slug,
  nameKo,
  nameEn,
  productCount,
  description,
}: {
  slug: string;
  nameKo: string;
  nameEn?: string;
  productCount: number;
  description: string;
}) {
  const label = nameEn && nameEn !== nameKo ? `${nameKo} ${nameEn}` : nameKo;

  return buildSeoMetadata({
    title: `${label} 면세 가격 비교 · 대표 상품 ${productCount}개`,
    description,
    path: `/brand/${slug}`,
    image: {
      path: `/og/brand/${slug}.png`,
      alt: `${label} 면세 가격 비교`,
    },
  });
}
