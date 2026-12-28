import { ArrowRight } from "lucide-react";
import Link from "./app-link";
import { SafeProductImage } from "./product-image";
import { useComparisonPrices } from "./use-comparison-prices";
import type { SearchDetailLink } from "./use-search-detail-links";
import { formatObservationTime } from "@/lib/observation-policy.mjs";
import { formatKrw, getStoreById, type Product } from "@/lib/site-data";
import { searchChoiceRow, strengthChoiceQuote } from "@/lib/search-alternatives";
import related from "./related-products.module.css";

type Props = {
  strengths: Product[];
  suggestions: Product[];
  otherSpecs: Product[];
  productImages: Record<string, string>;
  now: number;
  detailLink: SearchDetailLink;
};

export function SearchProductChoices({ strengths, suggestions, otherSpecs, productImages, now, detailLink }: Props) {
  const { rows, failed } = useComparisonPrices({ asOf: now, demandAt: null, rows: [] });
  if (strengths.length) return (
    <section className="surface-card" aria-label="향수 농도 선택">
      <h2 className="card-title">농도와 용량을 선택하세요</h2>
      <div className="strength-choices">{strengths.map(product => {
        const quote = !failed && strengthChoiceQuote(product, rows);
        return (
          <Link key={product.id} {...detailLink(product, "strength_choice", Boolean(quote))}>
            <strong>{product.query}</strong>
            {product.id === "p9" ? <span>EDT 75ml 규격 미확인 · 용량 구별법 보기</span> : (
              <span>
                {product.displayName}
                <span className="strength-price">
                  {quote ? <>
                    <strong>{getStoreById(quote.storeId)?.shortName} 로그인 전 {formatKrw(quote.krwPrice)}</strong>
                    <time dateTime={quote.observedAt}>{formatObservationTime(quote.observedAt)} KST 확인</time>
                  </> : "상세에서 판매처 확인"}
                </span>
              </span>
            )}
            <ArrowRight size={16} aria-hidden />
          </Link>
        );
      })}</div>
    </section>
  );

  function choices(items: Product[], other: boolean) {
    if (!items.length) return null;
    return (
      <section className="surface-card search-product-choices" aria-label={other ? "같은 상품의 다른 규격" : "비교할 상품 선택"}>
        <h2 className="card-title">{other ? "같은 상품의 다른 규격" : "어떤 상품을 찾으세요?"}</h2>
        {items.map(product => {
          const row = failed ? undefined : searchChoiceRow(product, rows);
          const quote = row?.quotes[0];
          return (
            <Link key={product.id} className={related.row} {...detailLink(product, other ? "other_spec" : "suggestion", Boolean(quote))}>
              <span aria-hidden className={related.thumb}>
                <SafeProductImage src={row?.image ?? productImages[product.id]} categorySlug={product.categorySlug} alt="" />
              </span>
              <span className={related.name}>
                <strong>{product.query}</strong>
                {product.query === product.name || product.query === product.displayName ? null : <small>{product.displayName}</small>}
              </span>
              <span className={related.price}>
                {quote ? <>
                  <strong>{formatKrw(quote.krwPrice)}</strong>
                  <small>{getStoreById(quote.storeId)?.shortName} 로그인 전 <time dateTime={quote.observedAt}>{formatObservationTime(quote.observedAt).slice(5)} KST</time></small>
                </> : <small>{product.id === "p9" ? "EDT 75ml 규격 미확인" : "공식 판매처 확인"}</small>}
              </span>
              <span className="choice-action"><span>상세 보기</span><ArrowRight aria-hidden size={16} /></span>
            </Link>
          );
        })}
      </section>
    );
  }
  return <>{choices(suggestions, false)}{choices(otherSpecs, true)}</>;
}
