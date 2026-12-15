import { load } from "cheerio";
import { parseGuestAmount, removeHiddenPriceNodes, conditionalPricePattern } from "../src/lib/guest-price.mjs";
import { isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { shillaDetail } from "../src/lib/shinsegae-product-details.mjs";

// Read the selected single item only. The same page contains other sizes, cart totals and member prices.
export function readShillaDetail(html, product, fetchedAt) {
  const detail = shillaDetail(product.id);
  if (!detail) return null;
  const $ = load(html);
  removeHiddenPriceNodes($);
  $('[aria-hidden="true"]').remove();
  const info = $(".pro_detail > .pro_info").has(".pro_price_offer");
  const codes = $(".product_info_number .product_number");
  if (info.length !== 1 || codes.length !== 1) return null;
  function code(label) {
    const rows = codes.find("li").filter((_, el) => $(el).children(".number_title").text().trim() === label);
    return rows.length === 1 ? rows.children(".number_text").text().trim() : "";
  }
  if (code("REF.NO") !== detail.ref || code("SKU.NO") !== detail.sku) return null;
  const name = info.find("p.info_name");
  const brand = info.find(".brand-info .bname-ko");
  const box = info.find(".pro_price_offer");
  const row = box.find(".pro_offer_group2 > .offer_cont").has(".dollar");
  if (name.length !== 1 || brand.length !== 1 || box.length !== 1 || row.length !== 1 ||
      /품절|판매\s*종료|일시\s*중단/.test(name.text() + box.text()) ||
      conditionalPricePattern.test(row.parent().text())) return null;
  const usd = row.children(".dollar");
  const won = row.children(".local");
  const dollars = usd.text().trim();
  const amount = won.text().trim().match(/^\(\s*([0-9,]+)\s*원\s*\)$/);
  const priceUsd = parseGuestAmount(dollars);
  const priceKrw = parseGuestAmount(amount?.[1]);
  if (usd.length !== 1 || won.length !== 1 || !dollars.startsWith("$") || !priceUsd ||
      !Number.isSafeInteger(priceKrw) || row.clone().children(".dollar,.local").remove().end().text().trim()) return null;
  const item = {
    id: "shilla-" + detail.sku, manufacturerRef: detail.ref, brand: brand.text().trim(),
    title: name.text().trim(), priceUsd, priceKrw, priceBasis: "guest",
    priceEvidenceUrl: detail.url, url: detail.url, fetchedAt,
  };
  return isVerifiedProductOffer(product, item) ? item : null;
}
