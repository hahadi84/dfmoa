import { OfferTable } from "@/components/offer-table";
import { selectPilotPrices } from "@/lib/price-display";
import type { LiveOffer } from "@/lib/search-types";

export function LivePriceUpdates({ productId, productSlug, page, collected, live, now }: {
  productId: string; productSlug: string; page: "product" | "search"; collected: LiveOffer[]; live: LiveOffer[]; now: number;
}) {
  const updates = selectPilotPrices(productId, [...collected, ...live], now).filter(row => {
    if (!live.includes(row)) return false;
    const previous = collected.find(offer => offer.storeId === row.storeId);
    return !previous || row.krwPrice !== previous.krwPrice || row.usdPrice !== previous.usdPrice;
  });
  if (!updates.length) return null;
  return <details className="surface-card">
    <summary>실시간 조회에서 새로 확인한 가격</summary>
    <OfferTable offers={updates} productId={productId} productSlug={productSlug} page={page} />
  </details>;
}
