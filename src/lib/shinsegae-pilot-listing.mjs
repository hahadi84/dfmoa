import { load } from "cheerio";
import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes } from "./guest-price.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "./whisky-pilot.mjs";

export function readShinsegaePilotListing(html, fetchedAt) {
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
    if (!bottle) continue;
    const title = card.find(".prodName").first().text().trim();
    const brand = card.find(".brandName").first().text().trim();
    const dollars = card.find(".saleDollar").first().text().trim();
    const won = card.find(".saleWon").first().text().trim();
    const priceUsd = dollars.startsWith("$") && parseGuestAmount(dollars);
    const priceKrw = won.endsWith("원") && parseGuestAmount(won);
    const previous = results.get(code);
    if (title !== bottle.title || brand !== bottle.brand || !priceKrw || !priceUsd ||
        conditionalPricePattern.test(card.text()) || /일시\s*품절|판매\s*종료|sold\s*out/i.test(card.text()) ||
        previous === null || (previous && (previous.priceKrw !== priceKrw || previous.priceUsd !== priceUsd))) {
      results.set(code, null);
      continue;
    }
    results.set(code, {
      id: "shinsegae-" + code, title, brand, priceUsd, priceKrw, priceBasis: "guest",
      regularUsdPrice: parseGuestAmount(card.find(".originPrice").first().text()),
      imageUrl: detail.find("img").first().attr("src"), url: SHINSEGAE_HOME, priceEvidenceUrl: SHINSEGAE_HOME, fetchedAt,
    });
  }
  return results;
}
