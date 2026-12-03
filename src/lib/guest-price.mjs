function positive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

// Shilla's search feed includes discounts even when the guest listing hides them.
export function shillaGuestPrice(item, exchangeRate) {
  const priceUsd = positive(item.userPrice?.guestPrice) ?? positive(item.userPrice?.salePrice);
  if (!priceUsd || !positive(exchangeRate)) return null;
  const discount = positive(item.discountPrice) ?? positive(item.userPrice?.discountPrice);
  return {
    priceUsd,
    priceKrw: Math.round(priceUsd * exchangeRate),
    regularUsdPrice: priceUsd,
    discountRate: null,
    priceBasis: "guest",
    ...(discount && discount < priceUsd ? {
      conditionalPriceUsd: discount,
      conditionalPriceKrw: Math.round(discount * exchangeRate),
    } : {}),
  };
}

// Older observations stored the discounted KRW/USD pair and the pre-discount USD price.
export function normalizeShillaSnapshotItem(item) {
  if (item.priceBasis === "guest") return item;
  const usd = positive(item.priceUsd);
  const krw = positive(item.priceKrw);
  const regular = positive(item.regularUsdPrice);
  if (!usd || !krw || !regular || usd > regular) return null;
  const prices = shillaGuestPrice({ userPrice: { salePrice: regular }, discountPrice: usd }, krw / usd);
  return { ...item, ...prices };
}

export const conditionalPricePattern = /로그인\s*(?:후|시|하면|전용|할인)|회원\s*(?:전용|할인|혜택|등급|가격|가(?!입))|쿠폰\s*(?:적용\s*가|할인가)|카드\s*(?:혜택가|적용가|할인가)|최대\s*혜택가|members?[\s-]*(?:only|price)|(?:sign|log)\s*in\s*(?:for|to)/i;

// Price elements may also include a percent, a second amount, or a membership prompt.
export function parseGuestAmount(value) {
  const match = String(value ?? "").normalize("NFKC").trim()
    .match(/^(?:US\$|\$|USD|KRW|₩)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:원|USD|KRW)?$/i);
  return match ? positive(match[1].replaceAll(",", "")) : undefined;
}

export function removeHiddenPriceNodes($) {
  $("script, style, template, [hidden], [style]").each((_, node) => {
    const element = $(node);
    if (element.is("script, style, template, [hidden]") ||
        /(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(element.attr("style") ?? "")) {
      element.remove();
    }
  });
}
