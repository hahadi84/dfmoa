import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes } from "../src/lib/guest-price.mjs";
import { load } from "cheerio";
import { pilotBottle, SHINSEGAE_HOME } from "../src/lib/whisky-pilot.mjs";
import { readShinsegaePilotListing } from "../src/lib/shinsegae-pilot-listing.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { createRetailerAccessCheck } from "../src/lib/retailer-access.mjs";
import { parseLotteSearchHtml } from "./lotte-fetcher.mjs";
import { parseShinsegaeSearchHtml } from "./shinsegae-fetcher.mjs";
import { SITE_SERVICE_URL } from "./site-operator-url.mjs";

function parseHyundai(html, query, product, fetchedAt) {
  const $ = load(html);
  const items = [];
  removeHiddenPriceNodes($);
  $(".prd_tit2[data-gooscd]").each((_, element) => {
    const card = $(element);
    if (conditionalPricePattern.test(card.closest("li").text() || card.text())) return;
    const sale = card.find(".sale").first();
    const won = card.find(".won").first();
    const priceUsd = parseGuestAmount(sale.text());
    const priceKrw = parseGuestAmount(won.text());
    const href = card.find("a[href]").first().attr("href");
    if ((!priceUsd && !priceKrw) || !href) return;
    const url = new URL(href, "https://m.hddfs.com");
    if (url.origin !== "https://m.hddfs.com") return;
    items.push({ id: "hyundai-" + card.attr("data-gooscd"), title: card.attr("data-goosnm") || card.find(".goosNm").text(),
      brand: card.attr("data-brannm") || card.find(".brand").text(), priceUsd, priceKrw, priceBasis: "guest", url: url.href, fetchedAt });
  });
  return items;
}

const retailers = [
  ["lotte", "https://kor.lottedfs.com/kr/search?comSearchWord=", parseLotteSearchHtml],
  ["shinsegae", "https://www.ssgdfs.com/kr/search/resultsTotal?query=", parseShinsegaeSearchHtml],
  ["hyundai", "https://m.hddfs.com/shop/sr/searchResult.do?searchType=basic&searchTerm=", parseHyundai],
];

export function readShinsegaeDetail(html, product, fetchedAt) {
  const listing = shinsegaeDetail(product.id);
  if (!listing) return [];
  const $ = load(html);
  removeHiddenPriceNodes($);
  $('[aria-hidden="true"]').remove();
  const info = $(".prInfo").filter((_, node) => $(node).find("h2.name").length > 0);
  if (info.length !== 1) return [];
  if (/일시\s*품절|재입고\s*알림|판매\s*종료/.test(info.text())) return [];
  const name = info.find("h2.name");
  const brand = name.find("em a").clone().children().remove().end().text().trim();
  const title = name.children("span").text().trim();
  const codeBox = $("#dtlInfo .infoCode .code");
  if (codeBox.length !== 1) return [];
  const codes = codeBox.children("span");
  const valueFor = label => codes.filter((_, node) =>
    $(node).clone().children().remove().end().text().trim() === label).children("em").text().trim();
  const manufacturerRef = valueFor("Ref.NO");
  if (manufacturerRef !== listing.ref || valueFor("상품 코드") !== listing.code) return [];
  const row = info.find(".priceInfoFlat .inWrap").filter((_, node) => $(node).children(".tit").text().trim() === "판매가");
  if (row.length !== 1 || conditionalPricePattern.test(row.text()) || /품절|판매\s*종료/.test(name.text() + row.text())) return [];
  const dollars = row.find(".info .dollarNum");
  const won = row.find(".info .saleNum");
  const priceUsd = parseGuestAmount(dollars.text());
  const priceKrw = parseGuestAmount(won.text());
  if (dollars.length !== 1 || won.length !== 1 || !dollars.text().trim().startsWith("$") ||
      !won.text().trim().endsWith("원") || !priceUsd || !Number.isSafeInteger(priceKrw)) return [];
  const item = { id: "shinsegae-" + listing.code, manufacturerRef, title, brand, priceUsd, priceKrw,
    priceBasis: "guest", priceEvidenceUrl: listing.url, url: listing.url, fetchedAt };
  return isVerifiedProductOffer(product, item) ? [item] : [];
}

export function createRetailerCollector(request = fetch) {
  const checkAccess = createRetailerAccessCheck(request);
  const deniedSearch = new Map();
  const rateLimited = new Set();
  const get = (url) => request(url, { headers: { "user-agent": "DFMOA/1.0 (+" + SITE_SERVICE_URL + ")" },
    redirect: "error", signal: AbortSignal.timeout(8000) });
  // Both pilot products use the same rotating public list during a collection run.
  let listing;
  async function readListing() {
    const response = await get(SHINSEGAE_HOME);
    if (!response.ok) return { httpStatus: response.status };
    const html = await response.text();
    const fetchedAt = new Date().toISOString();
    return { httpStatus: response.status, cards: readShinsegaePilotListing(html, fetchedAt), fetchedAt };
  }
  return (product, only) => Promise.all(retailers.filter(([store]) => !only || only.includes(store)).map(async ([store, base, parse]) => {
    const query = product.query;
    const bottle = store === "shinsegae" && pilotBottle(product.id);
    const detail = store === "shinsegae" && shinsegaeDetail(product.id);
    const searchUrl = detail ? detail.url : bottle ? SHINSEGAE_HOME : base + encodeURIComponent(query);
    const fetchedAt = new Date().toISOString();
    const record = { store, query, searchUrl, fetchedAt, queryAttempted: false, attempted_queries: [], items: [] };
    try {
      // A store-wide rate limit pauses all routes. A denied search page must not
      // consume every product's request budget or disable independent public listings.
      if (rateLimited.has(store)) return { ...record, status: "error", error: "retailer_rate_limit" };
      const search = !bottle && !detail;
      if (search && deniedSearch.has(base)) {
        return { ...record, status: "error", error: deniedSearch.get(base) };
      }
      // Reuse the permitted public page already fetched for whisky. No request
      // for a second page on denial, and no new timestamp on a cached card.
      if (detail && listing && Date.now() < listing.expires) {
        const page = await listing.result.catch(() => null);
        if (page?.httpStatus === 429) return { ...record, status: "error", error: "retailer_rate_limit" };
        const item = page?.cards?.get(detail.code);
        if (item && isVerifiedProductOffer(product, item)) {
          return { ...record, searchUrl: SHINSEGAE_HOME, fetchedAt: item.fetchedAt, httpStatus: page.httpStatus,
            queryAttempted: true, attempted_queries: [query], items: [item], status: "ok", error: null };
        }
      }
      await checkAccess(searchUrl);
      record.queryAttempted = true;
      record.attempted_queries.push(query);
      if (bottle) {
        if (!listing || Date.now() >= listing.expires) listing = { result: readListing(), expires: Date.now() + 300_000 };
        const { cards, fetchedAt: observedAt, httpStatus } = await listing.result;
        record.httpStatus = httpStatus;
        if (httpStatus === 429) rateLimited.add(store);
        if (!cards) throw new Error("request_failed_" + httpStatus);
        const item = cards.get(bottle.ssgCode);
        return { ...record, fetchedAt: observedAt, items: item ? [item] : [], status: item ? "ok" : "error",
          error: item ? null : cards.has(bottle.ssgCode) ? "product_match_failed" : "listing_not_featured" };
      }
      const response = await get(searchUrl);
      record.httpStatus = response.status;
      if (response.status === 429) rateLimited.add(store);
      if (search && [401, 403, 406].includes(response.status)) {
        deniedSearch.set(base, "request_failed_" + response.status);
      }
      if (!response.ok) throw new Error("request_failed_" + response.status);
      const html = await response.text();
      if (html.includes("/_fec_sbu/")) {
        if (search) deniedSearch.set(base, "cookie_or_login_required");
        throw new Error("cookie_or_login_required");
      }
      const observedAt = new Date().toISOString();
      const items = detail ? readShinsegaeDetail(html, product, observedAt) : parse(html, query, product, observedAt);
      return { ...record, fetchedAt: observedAt, items, status: items.length ? "ok" : "error", error: items.length ? null : "product_match_failed" };
    } catch (error) {
      if (error.message === "robots_or_terms_restricted")
        return { ...record, status: "disabled_by_policy", error: error.message };
      return { ...record, status: "error", error: error.message };
    }
  }));
}
