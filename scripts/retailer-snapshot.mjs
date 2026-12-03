import { conditionalPricePattern, parseGuestAmount, removeHiddenPriceNodes } from "../src/lib/guest-price.mjs";
import { load } from "cheerio";
import { pilotBottle, SHINSEGAE_HOME } from "../src/lib/whisky-pilot.mjs";
import { readShinsegaePilotListing } from "../src/lib/shinsegae-pilot-listing.mjs";
import robotsParser from "robots-parser";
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

export function createRetailerCollector(request = fetch) {
  const policies = new Map();
  const get = (url) => request(url, { headers: { "user-agent": "DFMOA/1.0 (+" + SITE_SERVICE_URL + ")" },
    redirect: "error", signal: AbortSignal.timeout(8000) });
  async function policy(origin) {
    if (!policies.has(origin)) {
      const url = origin + "/robots.txt";
      const response = await get(url);
      if (!response.ok) throw new Error("robots_http_" + response.status);
      policies.set(origin, robotsParser(url, await response.text()));
    }
    return policies.get(origin);
  }
  // Both pilot products use the same rotating public list during a collection run.
  let listing;
  async function readListing() {
    const response = await get(SHINSEGAE_HOME);
    if (!response.ok) return { httpStatus: response.status };
    const html = await response.text();
    const fetchedAt = new Date().toISOString();
    return { httpStatus: response.status, cards: readShinsegaePilotListing(html, fetchedAt), fetchedAt };
  }
  return (product) => Promise.all(retailers.map(async ([store, base, parse]) => {
    const query = product.query;
    const bottle = store === "shinsegae" && pilotBottle(product.id);
    const searchUrl = bottle ? SHINSEGAE_HOME : base + encodeURIComponent(query);
    const fetchedAt = new Date().toISOString();
    const record = { store, query, searchUrl, fetchedAt, queryAttempted: false, attempted_queries: [], items: [] };
    try {
      const rules = await policy(new URL(searchUrl).origin);
      if (rules.isAllowed(searchUrl, "DFMOA") !== true)
        return { ...record, status: "disabled_by_policy", error: "robots_or_terms_restricted" };
      record.queryAttempted = true;
      record.attempted_queries.push(query);
      if (bottle) {
        if (!listing || Date.now() >= listing.expires) listing = { result: readListing(), expires: Date.now() + 300_000 };
        const { cards, fetchedAt: observedAt, httpStatus } = await listing.result;
        record.httpStatus = httpStatus;
        if (!cards) throw new Error("request_failed_" + httpStatus);
        const item = cards.get(bottle.ssgCode);
        return { ...record, fetchedAt: observedAt, items: item ? [item] : [], status: item ? "ok" : "error",
          error: item ? null : cards.has(bottle.ssgCode) ? "product_match_failed" : "listing_not_featured" };
      }
      const response = await get(searchUrl);
      record.httpStatus = response.status;
      if (!response.ok) throw new Error("request_failed_" + response.status);
      const html = await response.text();
      if (html.includes("/_fec_sbu/")) throw new Error("cookie_or_login_required");
      const items = parse(html, query, product, fetchedAt);
      return { ...record, items, status: items.length ? "ok" : "error", error: items.length ? null : "product_match_failed" };
    } catch (error) {
      return { ...record, status: "error", error: error.message };
    }
  }));
}
