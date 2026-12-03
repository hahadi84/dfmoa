import { load } from "cheerio";
import { whiskyPilot } from "./whisky-pilot.mjs";
import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes, shillaGuestPrice } from "./guest-price.mjs";

async function readBottlePrice(bottle, readHtml) {
  const $ = load(await readHtml(bottle.shillaUrl));
  removeHiddenPriceNodes($);
  let price = null;
  for (const el of $("li.product_box").toArray()) {
    const card = $(el);
    if (!card.find(`a[data-code="${bottle.shillaCode}"]`).length ||
        card.find(".info_brand").first().text().trim() !== bottle.brand ||
        card.find(".info_name").first().text().trim() !== bottle.shillaTitle) continue;
    const box = card.find(".info_price").first();
    if (conditionalPricePattern.test(card.text())) return null;
    const usd = box.find(".p_sum > strong").text().trim();
    const krw = box.find(".p_sum > i").text().trim();
    if (!usd.startsWith("$") || !krw.endsWith("원")) return null;
    const priceUsd = parseGuestAmount(usd);
    const priceKrw = parseGuestAmount(krw);
    if (!priceUsd || !priceKrw || (price && (price.priceUsd !== priceUsd || price.priceKrw !== priceKrw))) return null;
    price = { priceBasis: "guest", priceKrw, priceUsd, regularUsdPrice: parseGuestAmount(box.find(".strike").text()) ?? priceUsd,
      discountRate: parseGuestAmount(box.find(".p_rate strong").text().replace(/%$/, "")) ?? null,
      priceEvidenceUrl: bottle.shillaUrl };
  }
  return price;
}

export async function readShillaListingPrices(items, readHtml) {
  const prices = new Map();
  for (const bottle of Object.values(whiskyPilot)) {
    if (items.some(item => item.skuNo === bottle.shillaSku && String(item.code) === bottle.shillaCode)) {
      const price = await readBottlePrice(bottle, readHtml).catch(() => null);
      if (price) prices.set(bottle.shillaSku, price);
    }
  }
  return prices;
}

export function shillaResultPrice(item, exchangeRate, listingPrices) {
  const bottle = Object.values(whiskyPilot).find(entry => entry.shillaSku === item.skuNo);
  if (!bottle) return shillaGuestPrice(item, exchangeRate);
  return String(item.code) === bottle.shillaCode ? listingPrices?.get(item.skuNo) ?? null : null;
}
