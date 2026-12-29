"use client";

import { useEffect, useMemo, useRef } from "react";
import { ArrowRight } from "lucide-react";
import Link from "./app-link";
import { trackEvent } from "@/lib/analytics";
import { getCategoryBySlug, getProductsByCategory, type Product } from "@/lib/site-data";
import { unpricedCatalogLink } from "@/lib/search-alternatives";
import styles from "./search-catalog-link.module.css";

type Props = { product: Product; priceState: string; hasChoices: boolean };

export function SearchCatalogLink({ product, priceState, hasChoices }: Props) {
  const category = getCategoryBySlug(product.categorySlug);
  const link = unpricedCatalogLink(product, getProductsByCategory(product.categorySlug), hasChoices);
  if (!category || !link) return null;
  return <CatalogAction product={product} priceState={priceState} label={category.name} {...link} />;
}

function CatalogAction({ product, priceState, label, href, count }: Omit<Props, "hasChoices"> & {
  label: string; href: string; count: number;
}) {
  const action = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  const details = useMemo(() => ({
    language: "ko", source_page: "search", placement: "unpriced_category",
    product_id: product.id, product_slug: product.slug, category_slug: product.categorySlug,
    price_state: priceState, item_count: count,
  }), [product, priceState, count]);

  useEffect(() => {
    if (seen.current || !action.current || !("IntersectionObserver" in window)) return;
    let visible = false;
    function record() {
      if (seen.current || !visible || document.visibilityState !== "visible") return;
      seen.current = true;
      observer.disconnect();
      trackEvent("shopping_catalog_view", details);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      record();
    }, { threshold: 0.5 });
    observer.observe(action.current);
    document.addEventListener("visibilitychange", record);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", record);
    };
  }, [details]);

  return (
    <div className={styles.catalog} ref={action}>
      <Link href={href} onClick={() => trackEvent("shopping_catalog_open", details)}>
        <strong>{label} 전체 {count}종 보기</strong>
        <small>최근 가격 확인순</small>
        <ArrowRight size={17} aria-hidden />
      </Link>
    </div>
  );
}
