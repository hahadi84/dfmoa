"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import Link from "./app-link";
import { SafeProductImage } from "./product-image";
import { usePriceCollections } from "./use-collected-prices";
import { trackEvent } from "@/lib/analytics";
import { relatedProductOffer } from "@/lib/recent-offers";
import { observationState, formatObservationTime } from "@/lib/observation-policy.mjs";
import { formatKrw, getStoreById, type Product } from "@/lib/site-data";
import type { RelatedProduct } from "@/lib/related-products";
import styles from "./related-products.module.css";

export function RelatedProducts({ source, items, categoryName, now }: {
  source: Product;
  items: RelatedProduct[];
  categoryName?: string;
  now: number;
}) {
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const ids = useMemo(() => visible ? items.map(item => item.id) : [], [visible, items]);
  const collections = usePriceCollections(ids);

  useEffect(() => {
    if (!section.current || !("IntersectionObserver" in window) || visible) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || entry.intersectionRatio < 0.25) return;
      observer.disconnect();
      setVisible(true);
      trackEvent("related_products_view", {
        source_page: "product", source_product_id: source.id, product_count: items.length,
      });
    }, { threshold: 0.25 });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [source.id, items.length, visible]);

  return (
    <section className={styles.related} aria-labelledby="related-products" ref={section}>
      <div className={styles.heading}>
        <h2 className="card-title" id="related-products">함께 비교할 상품</h2>
        <Link href={`/category/${source.categorySlug}`}>{categoryName} 더 보기</Link>
      </div>
      {items.map((item, index) => {
        const result = collections[item.id]?.result;
        const quote = result ? relatedProductOffer(item.id, result.offers, now, collections[item.id]?.checks) : item.quote;
        const priced = visible && quote && observationState(quote.observedAt, now) === "recent" && quote.krwPrice > 0;
        return (
          <Link key={item.id} href={`/product/${item.slug}`} className={styles.row}
            onClick={() => trackEvent("shopping_product_open", {
              source_page: "product", placement: "related_products", source_product_id: source.id,
              product_id: item.id, product_slug: item.slug, position: index + 1, has_price: Boolean(priced),
            })}>
            <span className={styles.thumb} aria-hidden>
              <SafeProductImage src={visible ? result?.productImageUrl ?? item.productImageUrl : undefined} categorySlug={source.categorySlug} alt="" />
            </span>
            <span className={styles.name}><strong>{item.label}</strong><small>{item.reason}</small></span>
            <span className={styles.price} data-nosnippet="">
              {priced ? <><strong>{formatKrw(quote.krwPrice)}</strong>
                <small>{getStoreById(quote.storeId)?.shortName} · <time dateTime={quote.observedAt}>{formatObservationTime(quote.observedAt).slice(5)}</time> 확인</small></>
                : <small>규격과 판매처 보기</small>}
            </span>
            <ChevronRight aria-hidden size={18} />
          </Link>
        );
      })}
    </section>
  );
}
