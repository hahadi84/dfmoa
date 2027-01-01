"use client";

import { trackEvent } from "@/lib/analytics";
import {
  buildOfficialSearchUrl,
  dutyFreeSources,
  formatDisplayTimestamp,
  getAggregatePriceCopy,
  getComparableSourcePrices,
  getPriceStatusLabel,
  getPriceStatusTone,
  getRoyalSaluteSearchLabel,
  getSourceAccessLabel,
  getSourceCtaLabel,
} from "@/lib/source-policy";
import { formatKrw, getStoreById, type Product, type StoreId } from "@/lib/site-data";
import type { SourcePrice } from "@/lib/search-types";

type OfficialSourceLinksProps = {
  query: string;
  compact?: boolean;
  product?: Product;
};

type SourcePriceStatusPanelProps = {
  datedOnly?: boolean;
  page?: "product" | "search";
  sourcePrices: SourcePrice[];
  query: string;
  showIntro?: boolean;
  product?: Product;
};

export function OfficialSourceLinks({ query, compact = false, product }: OfficialSourceLinksProps) {
  return (
    <div className={compact ? "official-link-row is-compact" : "official-link-row"}>
      {dutyFreeSources.map((source) => {
        const href = buildOfficialSearchUrl(source.id, query) ?? source.homepageUrl;
        const label = source.searchUrlTemplate ? `${source.name}에서 검색` : `${source.name} 공식몰`;

        return (
          <a
            key={source.id}
            className="official-link-button"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent("outbound_click_store", {
                store: source.id,
                product_slug: product?.slug ?? "search",
                product_id: product?.id,
                page_type: "search",
                source_status: "unavailable",
                source_page: "search",
                cta_type: source.searchUrlTemplate ? "official_search" : "official_home",
              })
            }
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}

export function SourcePriceStatusPanel({
  datedOnly = false,
  page = "product",
  sourcePrices,
  query,
  showIntro = true,
  product,
}: SourcePriceStatusPanelProps) {
  const comparablePrices = getComparableSourcePrices(sourcePrices);
  const ordered = [...sourcePrices].sort((a, b) =>
    (a.price ?? Number.MAX_VALUE) - (b.price ?? Number.MAX_VALUE)
  );
  const copy = getAggregatePriceCopy(sourcePrices);

  return (
    <div className="source-price-panel">
      {showIntro ? (
        <div className="price-state-callout">
          <div>
            <strong>{copy.title}</strong>
            <span>{copy.description}</span>
          </div>
          <span className="status-chip is-soft">{comparablePrices.length}개 가격</span>
        </div>
      ) : null}

      <div className="source-price-grid">
        {ordered.map((sourcePrice) => {
          const store = getStoreById(sourcePrice.sourceId as StoreId);
          const sourceHref =
            sourcePrice.sourceUrl || sourcePrice.searchUrl || buildOfficialSearchUrl(sourcePrice.sourceId, query);
          const searchLabel = getRoyalSaluteSearchLabel(product?.slug, sourceHref);
          const timestamp = formatDisplayTimestamp(sourcePrice.fetchedAt);
          const hasPrice = typeof sourcePrice.price === "number";
          const statusLabel = !hasPrice && sourcePrice.message?.includes("확인 당시 일시품절")
            ? "확인 당시 품절" : hasPrice && datedOnly ? "확인 당시 기록" : getPriceStatusLabel(sourcePrice.status);
          const source = dutyFreeSources.find((item) => item.id === sourcePrice.sourceId);

          return (
            <article
              key={sourcePrice.sourceId}
              className="source-price-card"
              data-priced={hasPrice || undefined}
              aria-label={`${sourcePrice.sourceName} ${statusLabel}`}
            >
              <div className="source-price-head">
                <strong>{store?.shortName ?? sourcePrice.sourceName}</strong>
                <span className={`status-chip ${getPriceStatusTone(sourcePrice.status)}`}>
                  {statusLabel}
                </span>
              </div>

              {hasPrice ? (
                <div className="source-price-value">
                  <strong>{formatKrw(sourcePrice.price ?? 0)}</strong>
                  <span>{timestamp ? `${timestamp} 확인` : "최근 확인 시각 없음"}</span>
                </div>
              ) : (
                <div className="source-price-value is-muted">
                  <span>{sourcePrice.message || getSourceAccessLabel(source?.accessPolicy ?? "limited")}</span>
                </div>
              )}

              {sourceHref ? (
                <a
                  className="source-price-cta"
                  href={sourceHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={searchLabel ?? `${sourcePrice.sourceName} 원본에서 확인`}
                  onClick={() =>
                    trackEvent("outbound_click_store", {
                      store: sourcePrice.sourceId,
                      product_id: product?.id,
                      product_slug: product?.slug ?? "search",
                      price_krw: sourcePrice.price ?? undefined,
                      source_status: sourcePrice.status,
                      page_type: page, source_page: page,
                      cta_type: sourcePrice.sourceUrl && !searchLabel && !/\/search(?:[/?]|$)/i.test(sourceHref) ? "original_source" : "official_search",
                    })
                  }
                >
                  {searchLabel ?? getSourceCtaLabel(sourcePrice)}
                </a>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
