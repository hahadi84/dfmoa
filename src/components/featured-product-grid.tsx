"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "@/components/app-link";
import { trackEvent } from "@/lib/analytics";
import { FavoriteButton } from "@/components/product-actions";
import { SafeProductImage } from "@/components/product-image";
import { categoryTitle, type CategoryProduct } from "@/lib/category-products";
import { formatKrw, getStoreById, type StoreId } from "@/lib/site-data";
import { buildOfficialSearchUrl, dutyFreeSources } from "@/lib/source-policy";
import { shillaDetail, shinsegaeDetail } from "@/lib/shinsegae-product-details.mjs";
import { pilotBottle } from "@/lib/whisky-pilot.mjs";
import { formatObservationTime } from "@/lib/observation-policy.mjs";

function detailUrl({ product, officialCode, ssgCode }: CategoryProduct, store: StoreId) {
  const pilot = pilotBottle(product.id);
  if (store === "shilla") {
    const code = shillaDetail(product.id)?.code ?? pilot?.shillaCode ?? officialCode;
    if (code && /^\d+$/.test(code)) return "https://www.shilladfs.com/estore/kr/ko/p/" + code;
  }
  if (store === "shinsegae") {
    const code = pilot?.ssgCode ?? ssgCode;
    if (code && /^\d{12}$/.test(code)) return "https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=" + code;
    return shinsegaeDetail(product.id)?.url;
  }
}

function StoreChoices({ item }: { item: CategoryProduct }) {
  const { product } = item;
  return <details className="category-official">
    <summary aria-label={"공식몰 확인 · " + categoryTitle(product)}>공식몰 확인<ChevronDown size={16} aria-hidden /></summary>
    <div>
      {dutyFreeSources.map(source => {
        const direct = detailUrl(item, source.id);
        const href = direct ?? buildOfficialSearchUrl(source.id, product.query) ?? source.homepageUrl;
        return <a key={source.id} href={href} target="_blank" rel="noopener noreferrer"
          aria-label={categoryTitle(product) + " " + source.name + (direct ? " 상품 상세" : " 공식 검색") + " (새 창)"}
          onClick={() => trackEvent("outbound_click_store", {
            store: source.id, source_page: "category", page_type: "category", category_slug: product.categorySlug,
            product_id: product.id, product_slug: product.slug, cta_type: direct ? "official_product" : "official_search",
          })}>
          {getStoreById(source.id)?.shortName} {direct ? "상품" : "검색"}<ExternalLink size={13} aria-hidden />
        </a>;
      })}
    </div>
  </details>;
}

function CategoryPrice({ price }: Pick<CategoryProduct, "price">) {
  if (!price) return <p className="featured-product-price no-price">최근 확인가 없음</p>;
  const { quotes, difference } = price;
  const first = quotes[0];
  const last = quotes[quotes.length - 1];
  return <div className="featured-product-price" data-nosnippet="">
    <strong>{difference !== null && "최저 "}{getStoreById(first.storeId)?.shortName} {formatKrw(first.krwPrice)}</strong>
    <time dateTime={first.observedAt}>{formatObservationTime(first.observedAt)} 확인</time>
    {difference !== null && <>
      <span>최고 {getStoreById(last.storeId)?.shortName} {formatKrw(last.krwPrice)}
        {difference ? " · 차액 " + formatKrw(difference) : " · 동일 가격"}</span>
      {last.observedAt !== first.observedAt && <time dateTime={last.observedAt}>{formatObservationTime(last.observedAt)} 확인</time>}
    </>}
  </div>;
}

export function FeaturedProductGrid({ rows }: { rows: CategoryProduct[] }) {
  return <div className="featured-products">
    <div className="featured-product-grid">
      {rows.map(item => {
        const { product, imageUrl, price, example, illustration } = item;
        const title = categoryTitle(product);
        return <article key={product.id} className="product-card featured-product-card">
          <div className="featured-product-card-head">
            <span>{product.brand}</span>
            <FavoriteButton product={product} className="product-card-favorite" />
          </div>
          <Link href={`/product/${product.slug}`} className="featured-product-link"
            onClick={() => trackEvent("shopping_product_open", {
              language: "ko", source_page: "category", category_slug: product.categorySlug,
              placement: "product_card", product_slug: product.slug,
            })}>
            <div className="featured-product-image">
              <SafeProductImage src={imageUrl} alt={example ?? title} categorySlug={product.categorySlug}
                fallback={<>
                  <SafeProductImage src={illustration ?? "/images/categories/" + product.categorySlug + ".webp"}
                    alt="" categorySlug={product.categorySlug} />
                  <small className="category-illustration" title="상품 유형을 설명하기 위해 생성한 이미지입니다">AI 예시</small>
                </>} />
              {example && <small className="category-model" title={example}>모델 예시</small>}
            </div>
            <div className="featured-product-copy">
              <h3 className="card-title">{title}</h3>
              {product.displayName !== title && <p className="section-copy">{product.displayName}</p>}
              <CategoryPrice price={price} />
            </div>
          </Link>
          <div className="product-card-actions">
            <StoreChoices item={item} />
            <Link className="text-link" href={`/search?q=${encodeURIComponent(product.query)}`}>국내가도 비교</Link>
          </div>
        </article>;
      })}
    </div>
    <p className="featured-product-source">
      최근 72시간 이내에 확인한 공개가입니다. 공식몰에서 선택한 옵션과 재고, 최종 결제 금액을 확인하세요.
    </p>
  </div>;
}
