import { load } from "cheerio";
import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes } from "./guest-price.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "./whisky-pilot.mjs";
import { featuredShinsegaeDetail, SHINSEGAE_BEAUTY, SHINSEGAE_LIQUOR } from "./shinsegae-product-details.mjs";

export function readShinsegaePilotListing(html, fetchedAt, source = SHINSEGAE_HOME) {
  if (![SHINSEGAE_HOME, SHINSEGAE_LIQUOR, SHINSEGAE_BEAUTY].includes(source)) throw new Error("unknown_listing");
  const $ = load(html);
  removeHiddenPriceNodes($);
  const cards = $(".prodCont");
  if (!cards.length) throw new Error("price_page_format");
  const results = new Map();
  for (const el of cards.toArray()) {
    const card = $(el);
    const detail = card.find("a[onclick*='goDetail']").first();
    const code = /\bgoos_cd\s*:\s*'([0-9]+)'/.exec(detail.attr("onclick") ?? "")?.[1];
    const bottle = Object.values(whiskyPilot).find(entry => entry.ssgCode === code);
    const listing = featuredShinsegaeDetail(code);
    if (!bottle && !listing) continue;
    if (source !== SHINSEGAE_HOME && source !== (bottle ? SHINSEGAE_LIQUOR : SHINSEGAE_BEAUTY)) continue;
    const title = card.find(".prodName").text().trim();
    const brand = card.find(".brandName").text().trim();
    // Only visible amounts count. The tracking attributes can contain member prices.
    const dollars = card.find(".saleDollar").text().trim();
    const won = card.find(".saleWon").text().trim();
    const priceUsd = dollars.startsWith("$") && parseGuestAmount(dollars);
    const priceKrw = won.endsWith("원") && parseGuestAmount(won);
    const previous = results.get(code);
    if (card.find(".saleDollar").length !== 1 || card.find(".saleWon").length !== 1 ||
        (detail.attr("data-prop-item_id") && detail.attr("data-prop-item_id") !== code) ||
        (bottle && (title !== bottle.title || brand !== bottle.brand)) ||
        (listing && (detail.attr("data-prop-item_id") !== code || detail.attr("data-prop-item_ref_no") !== listing.ref)) ||
        !Number.isSafeInteger(priceKrw) || !priceUsd ||
        conditionalPricePattern.test(card.text()) || /품절|재입고|판매\s*종료|sold\s*out/i.test(card.text()) ||
        card.find('img[alt*="품절"], img[alt*="재입고"]').length ||
        previous === null || (previous && (previous.priceKrw !== priceKrw || previous.priceUsd !== priceUsd ||
          previous.brand !== brand || previous.title !== title))) {
      results.set(code, null);
      continue;
    }
    results.set(code, {
      id: "shinsegae-" + code, title, brand, priceUsd, priceKrw, priceBasis: "guest",
      regularUsdPrice: parseGuestAmount(card.find(".originPrice").first().text()),
      ...(listing && { manufacturerRef: listing.ref }),
      imageUrl: detail.find("img").first().attr("src"), url: listing?.url ?? source, priceEvidenceUrl: source, fetchedAt,
    });
  }
  return results;
}
