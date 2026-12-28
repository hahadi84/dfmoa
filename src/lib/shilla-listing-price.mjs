import { load } from "cheerio";
import { royalSaluteShilla, whiskyPilot } from "./whisky-pilot.mjs";
import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes, shillaGuestPrice } from "./guest-price.mjs";

const bottles = [...Object.values(whiskyPilot), royalSaluteShilla];

async function readBottlePrice(bottle, readHtml) {
  const $ = load(await readHtml(bottle.shillaUrl));
  removeHiddenPriceNodes($);
  let price = null;
  for (const el of $("li.product_box").toArray()) {
    const card = $(el);
    if (!card.find(`a[data-code="${bottle.shillaCode}"]`).length) continue;
    if (card.find(".info_brand").text().trim() !== bottle.brand ||
        card.find(".info_name").text().trim() !== bottle.shillaTitle ||
        conditionalPricePattern.test(card.text()) || /품절|재입고|판매\s*종료|sold\s*out/i.test(card.text()) ||
        card.find('img[alt*="품절"], img[alt*="재입고"]').length) return null;
    const box = card.find(".info_price");
    if (box.length !== 1 || box.find(".p_sum").length !== 1) return null;
    const usd = box.find(".p_sum > strong").text().trim();
    const krw = box.find(".p_sum > i").text().trim();
    if (!usd.startsWith("$") || !krw.endsWith("원")) return null;
    const priceUsd = parseGuestAmount(usd);
    const priceKrw = parseGuestAmount(krw);
    if (!priceUsd || !Number.isSafeInteger(priceKrw) || (price && (price.priceUsd !== priceUsd || price.priceKrw !== priceKrw))) return null;
    price = { priceBasis: "guest", priceKrw, priceUsd, regularUsdPrice: parseGuestAmount(box.find(".strike").text()) ?? priceUsd,
      discountRate: parseGuestAmount(box.find(".p_rate strong").text().replace(/%$/, "")) ?? null,
      priceEvidenceUrl: bottle.shillaUrl };
  }
  return price;
}

export async function readShillaListingPrices(items, readHtml) {
  const prices = new Map();
  for (const bottle of bottles) {
    if (items.some(item => item.skuNo === bottle.shillaSku && String(item.code) === bottle.shillaCode)) {
      const price = await readBottlePrice(bottle, readHtml).catch(() => null);
      if (price) prices.set(bottle.shillaSku, price);
    }
  }
  return prices;
}

export function shillaResultPrice(item, exchangeRate, listingPrices) {
  const bottle = bottles.find(entry => entry.shillaSku === item.skuNo);
  if (!bottle) {
    const price = shillaGuestPrice(item, exchangeRate);
    // The public search card drops fractions of a won. Use exact hundredths
    // for whole-dollar prices, leaving stored observations and discounts alone.
    const rate = Math.round(exchangeRate * 100);
    if (price && Number.isSafeInteger(price.priceUsd) && rate / 100 === Number(exchangeRate)) {
      price.priceKrw = Math.floor(price.priceUsd * rate / 100);
    }
    return price;
  }
  return String(item.code) === bottle.shillaCode ? listingPrices?.get(item.skuNo) ?? null : null;
}
