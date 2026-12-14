import { load } from "cheerio";

/**
 * A valid zero-result page can omit the results array. A missing array by
 * itself is not evidence of a clean miss.
 * @template T
 * @param {{results?: T[], pagination?: {totalNumberOfResults?: number}} | null} payload
 * @returns {T[]}
 */
export function shillaSearchRows(payload) {
  if (Array.isArray(payload?.results)) return payload.results;
  if (payload?.results == null && payload?.pagination?.totalNumberOfResults === 0) return [];
  throw new Error("price_page_format");
}

// Keep the manufacturer's reference and size on the same SKU as its public price.
// Search terms and bare numbers (productCapacity has no unit) are not evidence.
export function shillaProductIdentity(item) {
  const rawTitle = String(item.productNameForDisp ?? item.name ?? "").replace(/\s+/g, " ").trim();
  if (!rawTitle || item.hideWonPrice === true) return null;
  const manufacturerRef = typeof item.refNo === "string" ? item.refNo.trim() || undefined : undefined;
  let title = rawTitle;
  if (item.prodAttrType?.name === "용량") {
    const size = String(item.prodAttrValue ?? "").trim().toLowerCase().replace(/\s+/g, "");
    if (!/^\d+(?:\.\d+)?(?:ml|g)$/.test(size) || !(parseFloat(size) > 0)) return null;
    const printed = rawTitle.match(/\d+(?:[.,]\d+)?\s*(?:ml|g|kg|cl|l|oz)(?![a-z])/gi) ?? [];
    if (printed.some(value => value.toLowerCase().replace(/\s+/g, "") !== size)) return null;
    // This name is shared by 30 and 100 ml and also occurs on non-cologne products.
    if (!printed.length && rawTitle === "잉글리쉬 페어 앤 프리지아 코롱" &&
        item.skuNo === "084613000034" && manufacturerRef === "L26L01" && size === "100ml") {
      title = rawTitle + " " + size;
    }
  }
  return { title, manufacturerRef, rawTitle };
}

// The guest search page supplies its form settings either in the form or in ACC.config.
export function readShillaSearchPage(html) {
  const $ = load(html);
  const csrfToken = $('input[name="CSRFToken"]').val() ||
    html.match(/ACC\.config\.CSRFToken\s*=\s*["']([^"']+)["']/)?.[1];
  const exchangeRate = Number(String($("#exchangeRate").val() ?? "").replaceAll(",", ""));
  return { csrfToken, exchangeRate: Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : undefined };
}
