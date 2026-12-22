import { load } from "cheerio";
import { parseGuestAmount, removeHiddenPriceNodes, conditionalPricePattern } from "../src/lib/guest-price.mjs";
import { isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { shillaCollectionDetail } from "../src/lib/shinsegae-product-details.mjs";

// Read the selected single item only. The same page contains other sizes, cart totals and member prices.
export function readShillaDetail(html, product, fetchedAt) {
  return inspectShillaDetail(html, product, fetchedAt).item ?? null;
}

export function inspectShillaDetail(html, product, fetchedAt) {
  const detail = shillaCollectionDetail(product.id);
  const mismatch = { error: "product_match_failed" };
  if (!detail) return mismatch;
  const $ = load(html);
  removeHiddenPriceNodes($);
  $('[aria-hidden="true"]').remove();
  const info = $(".pro_detail > .pro_info").has(".pro_price_offer");
  const codes = $(".product_info_number .product_number");
  if (info.length !== 1 || codes.length !== 1) return mismatch;
  function code(label) {
    const rows = codes.find("li").filter((_, el) => $(el).children(".number_title").text().trim() === label);
    return rows.length === 1 ? rows.children(".number_text").text().trim() : "";
  }
  if (code("REF.NO") !== detail.ref || code("SKU.NO") !== detail.sku) return mismatch;
  const name = info.find("p.info_name");
  const brand = info.find(".brand-info .bname-ko");
  const box = info.find(".pro_price_offer");
  const row = box.find(".pro_offer_group2 > .offer_cont").has(".dollar");
  if (name.length !== 1 || brand.length !== 1 || box.length !== 1) return mismatch;
  const identity = { id: "shilla-" + detail.sku, manufacturerRef: detail.ref,
    brand: brand.text().trim(), title: name.text().trim() };
  if (!isVerifiedProductOffer(product, identity)) return mismatch;
  // Shilla leaves a price visible on sold-out products. Ignore recommendations,
  // restock popups and alternate sizes outside the selected purchase controls.
  const controls = $(".pro_top_btnarea");
  if (controls.find(".pro_total_info .sold_out").length ||
      /품절|판매\s*종료|일시\s*중단/.test(name.text() + box.text())) return { error: "sold_out" };
  const selected = controls.find(".pro_total_info").filter((_, el) =>
    $(el).hasClass("code" + detail.code) || $(el).find(".add_remove.code" + detail.code).length > 0);
  if (controls.length !== 1 || selected.length !== 1 || selected.find(".total_sum").length !== 1 ||
      !/바로\s*구매/.test(controls.text())) return { error: "stock_unverified" };
  if (row.length !== 1 || box.find(".dollar").length !== 1 ||
      conditionalPricePattern.test(row.parent().text())) return mismatch;
  const usd = row.children(".dollar");
  const won = row.children(".local");
  const dollars = usd.text().trim();
  const amount = won.text().trim().match(/^\(\s*([0-9,]+)\s*원\s*\)$/);
  const priceUsd = parseGuestAmount(dollars);
  const priceKrw = parseGuestAmount(amount?.[1]);
  if (usd.length !== 1 || won.length !== 1 || !dollars.startsWith("$") || !priceUsd ||
      !Number.isSafeInteger(priceKrw) || row.clone().children(".dollar,.local").remove().end().text().trim()) return mismatch;
  return { item: {
    ...identity, priceUsd, priceKrw, priceBasis: "guest",
    priceEvidenceUrl: detail.url, url: detail.url, fetchedAt,
  } };
}
