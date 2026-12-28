import { isVerifiedProductOffer, supportsOfferValidation } from "../src/lib/product-offer-validation.mjs";
import verifiedIdentities from "../src/lib/verified-offer-identities.json" with { type: "json" };
import { readShillaSearchPage, shillaProductIdentity, shillaSearchRows } from "../src/lib/shilla-search-page.mjs";
import { readShillaListingPrices, shillaResultPrice } from "../src/lib/shilla-listing-price.mjs";
import { createRetailerAccessCheck } from "../src/lib/retailer-access.mjs";
import { load } from "cheerio";
import { fileURLToPath } from "node:url";
import { SITE_SERVICE_URL } from "./site-operator-url.mjs";
import { shillaCollectionDetail } from "../src/lib/shinsegae-product-details.mjs";
import { inspectShillaDetail } from "./shilla-detail.mjs";
import { tsuyosaCandidate, tsuyosaModels } from "../src/lib/tsuyosa.mjs";

// One scheduler per host for the form, its results and any public brand listing.
const checkAccess = createRetailerAccessCheck();
const SHILLA_BASE_URL = "https://www.shilladfs.com";
const SEARCH_PATH = "/estore/kr/ko/search";
const AJAX_PRODUCTS_URL = `${SHILLA_BASE_URL}/estore/kr/ko/ajaxProducts`;
const USER_AGENT = `DFMOA/1.0 (+${SITE_SERVICE_URL})`;
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const VARIANT_TOKENS = [
  "absolu",
  "body mist",
  "cologne",
  "edt",
  "homme",
  "intense",
  "men",
  "mist",
  "parfum extrait",
  "바디 미스트",
];
const cache = new Map();

function nowKstIso() {
  const date = new Date();
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${formatter.format(date).replace(" ", "T")}+09:00`;
}

export function formatKstMinute(value) {
  if (!value) {
    return "";
  }

  return value.replace("T", " ").slice(0, 16);
}

function cleanText(value) {
  return String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeText(value) {
  return cleanText(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactText(value) {
  return normalizeText(value).replace(/\s+/g, "");
}

function getTokens(value) {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 1);
}

function getVolumeTokens(value) {
  return cleanText(value)
    .match(/\d+(?:\.\d+)?\s?(?:ml|g|kg|oz|cl|l)\b/gi)
    ?.map((token) => normalizeText(token).replace(/\s+/g, "")) ?? [];
}

function getSearchUrl(query) {
  return `${SHILLA_BASE_URL}${SEARCH_PATH}?text=${encodeURIComponent(query)}`;
}

function removeVolumeTerms(value) {
  return cleanText(value).replace(/\b\d+(?:\.\d+)?\s?(?:ml|g|kg|oz|cl|l)\b/gi, "").trim();
}

function getMatchedVia(query, originalQuery) {
  const normalizedQuery = normalizeText(query);
  const normalizedOriginal = normalizeText(originalQuery);

  if (normalizedQuery === normalizedOriginal) {
    return "original";
  }

  if (compactText(query) === compactText(originalQuery) && normalizedQuery !== normalizedOriginal) {
    return "alias_nospace";
  }

  if (/[a-z]/i.test(query)) {
    return "alias_en";
  }

  return "alias_nospace";
}

function buildQueryAttempts(originalQuery, product) {
  if (product?.id === "p52") {
    return tsuyosaModels.map(({ ref }) => ({ query: ref, matchedVia: "model_reference" }));
  }
  const attempts = [];
  const seen = new Set();
  const push = (query, matchedVia = getMatchedVia(query, originalQuery)) => {
    const cleaned = cleanText(query);
    const key = normalizeText(cleaned);

    if (!cleaned || seen.has(key)) {
      return;
    }

    seen.add(key);
    attempts.push({ query: cleaned, matchedVia });
  };

  push(originalQuery, "original");

  for (const alias of product?.aliases ?? []) {
    push(alias);
  }

  push(compactText(originalQuery), "alias_nospace");

  for (const alias of product?.aliases ?? []) {
    push(compactText(alias), "alias_nospace");
  }

  push(removeVolumeTerms(originalQuery));

  for (const alias of product?.aliases ?? []) {
    push(removeVolumeTerms(alias));
  }

  // Unsupported models can only be reviewed, never verified by adding more aliases.
  const limit = product && !supportsOfferValidation(product) ? 1 : 3;
  return attempts.slice(0, limit);
}

function getHeaders(extraHeaders = {}) {
  return {
    "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    "cache-control": "no-cache",
    pragma: "no-cache",
    "user-agent": USER_AGENT,
    ...extraHeaders,
  };
}

async function fetchWithTimeout(url, init = {}, onRequest) {
  await checkAccess(url);
  onRequest?.();
  const response = await fetch(url, {
    ...init,
    redirect: "error",
    headers: getHeaders(init.headers),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response;
}

function extractResponseCookies(headers) {
  const getSetCookie = headers.getSetCookie;

  if (typeof getSetCookie === "function") {
    return getSetCookie.call(headers);
  }

  const rawSetCookie = headers.get("set-cookie");

  if (!rawSetCookie) {
    return [];
  }

  return rawSetCookie.split(/,(?=\s*[^;,=\s]+=[^;]+)/g);
}

function resolveUrl(url) {
  const cleaned = cleanText(url);

  if (!cleaned) {
    return null;
  }

  if (cleaned.startsWith("//")) {
    return `https:${cleaned}`;
  }

  if (cleaned.startsWith("http")) {
    return cleaned;
  }

  if (cleaned.startsWith("/")) {
    return `${SHILLA_BASE_URL}${cleaned}`;
  }

  return `${SHILLA_BASE_URL}/${cleaned}`;
}

function isPlaceholderImage(url) {
  return !url || /no[_-]?image|coming|dummy|blank/i.test(url);
}

function extractGalleryImageUrl(item) {
  const preferredSizes = ["320X", "210X", "470X", "100X", "80X", "0X"];

  for (const galleryImage of item.galleryImages ?? []) {
    for (const size of preferredSizes) {
      const imageUrl = resolveUrl(galleryImage?.[size]?.url);

      if (!isPlaceholderImage(imageUrl)) {
        return imageUrl;
      }
    }

    for (const image of Object.values(galleryImage ?? {})) {
      const imageUrl = resolveUrl(image?.url);

      if (!isPlaceholderImage(imageUrl)) {
        return imageUrl;
      }
    }
  }

  return null;
}

function buildImageMap(html) {
  const $ = load(html);
  const imageMap = new Map();

  $("li, .product-list-item, .product-item").each((_, element) => {
    const root = $(element);
    const skuNo = cleanText(root.find("[data-skuno]").first().attr("data-skuno") ?? root.find("[data-sku]").first().attr("data-sku"));
    const title = cleanText(root.find(".info_name").first().text());
    const src =
      root.find("img").first().attr("data-src") ??
      root.find("img").first().attr("src") ??
      root.find("source").first().attr("srcset");
    const imageUrl = resolveUrl(src?.split(",")[0]?.trim().split(/\s+/)[0]);

    if (!imageUrl || isPlaceholderImage(imageUrl)) {
      return;
    }

    if (skuNo) {
      imageMap.set(skuNo, imageUrl);
    }

    if (title) {
      imageMap.set(normalizeText(title), imageUrl);
    }
  });

  return imageMap;
}

function buildMatchText(product, query) {
  if (!product) {
    return query;
  }

  return [
    product.brand,
    product.name,
    product.displayName,
    product.query,
    product.volume,
    ...(product.aliases ?? []),
    ...(product.searchTerms ?? []),
  ].join(" ");
}

function getBrandSignalTokens(product, query) {
  if (!product) {
    return getTokens(query).slice(0, 1);
  }

  return Array.from(
    new Set(
      [
        product.brand,
        ...getTokens(product.query).slice(0, 2),
        ...(product.aliases ?? []).map((alias) => getTokens(alias)[0]),
      ]
        .flatMap((value) => getTokens(value))
        .map((token) => token.replace(/\s+/g, ""))
        .filter((token) => token.length > 1 && !/\d/.test(token))
    )
  );
}

function hasDistinctiveProductSignal(product, haystack, compactHaystack) {
  if (!product) {
    return true;
  }

  const volumeTokens = new Set(getVolumeTokens(product.volume));
  const brandTokens = new Set(
    [...getTokens(product.brand), ...getTokens(product.query).slice(0, 1)].map((token) => token.replace(/\s+/g, ""))
  );
  const distinctiveTokens = Array.from(
    new Set(
      [product.name, product.displayName, product.query, ...(product.searchTerms ?? [])]
        .flatMap((value) => getTokens(value))
        .map((token) => token.replace(/\s+/g, ""))
        .filter((token) => token.length > 2 && !volumeTokens.has(token) && !brandTokens.has(token))
    )
  );

  if (!distinctiveTokens.length) {
    return true;
  }

  return distinctiveTokens.some((token) => haystack.includes(token) || compactHaystack.includes(token));
}

function scoreItem(item, query, product) {
  const title = cleanText(item.productNameForDisp ?? item.name);
  const brand = cleanText(
    item.brandDisplayName ??
      item.brandName ??
      item.brandCategory?.displayName ??
      item.brandCategory?.brandName ??
      item.brandCategory?.enName
  );
  const attributeText = cleanText(`${item.prodAttrType?.name ?? ""} ${item.prodAttrValue ?? ""}`);
  const brandAliasText = cleanText(
    `${item.brandCategory?.displayName ?? ""} ${item.brandCategory?.brandName ?? ""} ${item.brandCategory?.enName ?? ""}`
  );
  const haystack = normalizeText(`${brand} ${brandAliasText} ${title} ${attributeText}`);
  const compactHaystack = compactText(`${brand} ${brandAliasText} ${title} ${attributeText}`);
  const matchText = buildMatchText(product, query);
  const matchTokens = Array.from(new Set(getTokens(matchText))).filter((token) => token.length > 2);
  const volumeTokens = getVolumeTokens(product?.volume ?? query);
  const itemVolumeTokens = getVolumeTokens(`${title} ${attributeText}`);
  const brandTokens = getBrandSignalTokens(product, query);
  const hasBrandMatch =
    !brandTokens.length || brandTokens.some((token) => haystack.includes(token) || compactHaystack.includes(token));
  let score = 0;

  if (!hasDistinctiveProductSignal(product, haystack, compactHaystack)) {
    return -100;
  }

  if (!hasBrandMatch) {
    return -100;
  }

  if (volumeTokens.length && volumeTokens.every((token) => compactHaystack.includes(token))) {
    score += 40;
  } else if (volumeTokens.length && itemVolumeTokens.length) {
    return -100;
  }

  if (hasBrandMatch) {
    score += 35;
  }

  for (const token of matchTokens) {
    const compactToken = token.replace(/\s+/g, "");

    if (haystack.includes(token) || compactHaystack.includes(compactToken)) {
      score += token.length >= 4 ? 8 : 4;
    }
  }

  const expectedText = normalizeText(matchText);

  for (const variantToken of VARIANT_TOKENS) {
    if (haystack.includes(variantToken) && !expectedText.includes(variantToken)) {
      return -100;
    }
  }

  return score;
}

export function selectShillaItems(items, query, product, exchangeRate, imageMap, fetchedAt, listingPrice = null) {
  return selectShillaOffers(items, query, product, exchangeRate, imageMap, fetchedAt, listingPrice).items;
}

function selectShillaOffers(rows, query, product, exchangeRate, imageMap, fetchedAt, listingPrice) {
  const validate = product && supportsOfferValidation(product);
  const reviewWatch = product?.id === "p52";
  const ranked = rows
    .map((item) => ({
      item,
      score: scoreItem(item, query, product),
    }))
    .filter(({ score }) => reviewWatch || validate || score >= 40)
    .sort((left, right) => right.score - left.score);
  const items = [];
  let unavailable = false;
  for (const row of ranked) {
    const offer = toPublicItem(row, exchangeRate, imageMap, query, fetchedAt, listingPrice);
    if (!offer || (reviewWatch ? !tsuyosaCandidate(offer) : validate && !isVerifiedProductOffer(product, offer))) continue;
    // Search results retain prices on unavailable variants. An unrelated
    // sold-out SKU must not suppress a retry for the requested product.
    const { stockAvailable, stockReserved, code } = row.item;
    if (stockAvailable != null && stockAvailable <= 0 && !(stockReserved > 0)) {
      unavailable = true;
      continue;
    }
    const detail = verifiedIdentities[product?.id]?.sourceUrl;
    if (detail === SHILLA_BASE_URL + "/estore/kr/ko/p/" + code) offer.url = detail;
    items.push(offer);
    if (items.length === 3) break;
  }
  return { items, unavailable };
}

function toPublicItem({ item, score }, exchangeRate, imageMap, query, fetchedAt, listingPrice) {
  const skuNo = cleanText(item.skuNo);
  const code = cleanText(item.code);
  const identity = shillaProductIdentity(item);
  if (!identity) return null;
  const { title, manufacturerRef, rawTitle } = identity;
  const brand = cleanText(
    item.brandDisplayName ??
      item.brandName ??
      item.brandCategory?.displayName ??
      item.brandCategory?.brandName ??
      item.brandCategory?.enName
  );
  const prices = shillaResultPrice(item, exchangeRate, listingPrice);
  if (!skuNo || !title || !brand || !prices) {
    return null;
  }

  return {
    id: `shilla-${skuNo}`,
    manufacturerRef,
    title,
    brand,
    ...prices,
    url: getSearchUrl(code ? rawTitle : query),
    imageUrl:
      extractGalleryImageUrl(item) ??
      imageMap.get(code) ??
      imageMap.get(skuNo) ??
      imageMap.get(normalizeText(title)) ??
      null,
    matchScore: Math.max(score, 0),
    fetchedAt,
  };
}

async function fetchShillaPricesOnce(query, options = {}, matchedVia = "original") {
  const trimmedQuery = cleanText(query);
  let fetchedAt = nowKstIso();
  const cacheKey = `${trimmedQuery}::${options.product?.slug ?? ""}::${matchedVia}`;

  if (!trimmedQuery) {
    return {
      store: "shilla",
      query: trimmedQuery,
      items: [],
      fetchedAt,
      status: "error",
      error: "검색어가 비어 있습니다.",
      matched_via: matchedVia,
    };
  }

  const cached = cache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  let queryAttempted = false;
  try {
    const searchUrl = getSearchUrl(trimmedQuery);
    const searchResponse = await fetchWithTimeout(searchUrl, {}, () => { queryAttempted = true; });
    const html = await searchResponse.text();
    const { csrfToken, exchangeRate } = readShillaSearchPage(html);
    const cookieHeader = extractResponseCookies(searchResponse.headers)
      .map((cookie) => cookie.split(";")[0])
      .filter(Boolean)
      .join("; ");

    if (!csrfToken || !exchangeRate || !cookieHeader) {
      throw new Error("cookie_or_login_required");
    }

    const requestBody = new URLSearchParams({
      json: JSON.stringify({
        category: [],
        sort: "topSelling",
        size: "40",
        page: 0,
        text: trimmedQuery,
        within: "",
        query: "",
        pagination: "",
        condition: {
          brand: [],
          gender: [],
          priceRange: [0, 999999],
          discountRate: "0",
          giftYnOption: false,
          isNewProductOption: false,
          fastShopYnOption: false,
          fiveHourShopYnOption: false,
          parallelImportationOption: false,
          couponYnOption: false,
          flatPriceYnOption: false,
        },
      }),
      CSRFToken: csrfToken,
    });
    const ajaxResponse = await fetchWithTimeout(AJAX_PRODUCTS_URL, {
      method: "POST",
      headers: {
        accept: "application/json, text/javascript, */*; q=0.01",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        origin: SHILLA_BASE_URL,
        referer: searchUrl,
        cookie: cookieHeader,
        "x-requested-with": "XMLHttpRequest",
      },
      body: requestBody,
    });
    const payload = await ajaxResponse.json();
    const imageMap = buildImageMap(html);
    const results = shillaSearchRows(payload);
    const listingPrice = await readShillaListingPrices(results, async url => {
      return (await fetchWithTimeout(url)).text();
    }).catch(() => null);
    fetchedAt = nowKstIso();
    const { items, unavailable } = selectShillaOffers(results, trimmedQuery, options.product, exchangeRate, imageMap, fetchedAt, listingPrice);
    const result = {
      store: "shilla",
      query: trimmedQuery,
      searchUrl,
      queryAttempted,
      items,
      fetchedAt,
      status: items.length ? "ok" : "error",
      error: items.length ? undefined : unavailable ? "stock_unverified" : "product_match_failed",
      matched_via: matchedVia,
    };

    cache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      result,
    });

    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "unknown_error";
    return {
      store: "shilla",
      query: trimmedQuery,
      searchUrl: getSearchUrl(trimmedQuery),
      queryAttempted,
      items: [],
      fetchedAt,
      status: "error",
      matched_via: matchedVia,
      error:
        errorMessage.includes("Timeout") || errorMessage.includes("aborted")
          ? "타임아웃"
          : errorMessage,
    };
  }
}

export async function fetchShillaPrices(query, options = {}) {
  const detail = shillaCollectionDetail(options.product?.id);
  if (detail) {
    const result = { store: "shilla", query, searchUrl: detail.url, status: "error", items: [],
      fetchedAt: nowKstIso(), matched_via: "product_detail", queryAttempted: false, attempted_queries: [] };
    try {
      const response = await fetchWithTimeout(detail.url, {}, () => {
        result.queryAttempted = true;
        result.attempted_queries.push(detail.ref);
      });
      const html = await response.text();
      result.fetchedAt = nowKstIso();
      const { item, error } = inspectShillaDetail(html, options.product, result.fetchedAt);
      return item ? { ...result, status: "ok", items: [item], error: null } : { ...result, error };
    } catch (error) {
      if (error.message === "robots_or_terms_restricted") result.status = "disabled_by_policy";
      return { ...result, error: error.message };
    }
  }
  const attempts = buildQueryAttempts(query, options.product);
  const attemptedQueries = [];
  let lastResult = null;
  let originalFailureLogged = false;

  for (const [index, attempt] of attempts.entries()) {
    if (index > 0 && !originalFailureLogged) {
      console.error(`[shilla] original query failed for ${options.product?.slug ?? cleanText(query)}, trying aliases...`);
      originalFailureLogged = true;
    }

    if (index > 0) {
      console.error(`[shilla] trying alias: ${attempt.query}`);
    }

    const result = await fetchShillaPricesOnce(attempt.query, options, attempt.matchedVia);
    lastResult = result;
    if (result.queryAttempted) attemptedQueries.push(attempt.query);

    if (result.status === "ok" && result.items.length) {
      return {
        ...result,
        attempted_queries: attemptedQueries,
      };
    }
    // An access denial or invalid response is not a reason to try a different spelling.
    if (!result.queryAttempted || result.error !== "product_match_failed") break;
  }

  return {
    ...(lastResult ?? {
      store: "shilla",
      query: cleanText(query),
      searchUrl: getSearchUrl(query),
      items: [],
      fetchedAt: nowKstIso(),
      status: "error",
      error: "product_match_failed",
      matched_via: "original",
    }),
    queryAttempted: attemptedQueries.length > 0,
    query: cleanText(query),
    searchUrl: getSearchUrl(query),
    attempted_queries: attemptedQueries,
    error: lastResult?.error ?? "product_match_failed",
  };
}

export const shillaCrawlerConfig = {
  userAgent: USER_AGENT,
  timeoutMs: REQUEST_TIMEOUT_MS,
  cacheTtlMs: CACHE_TTL_MS,
};

function getCliQuery(argv) {
  const queryFlagIndex = argv.findIndex((arg) => arg === "--query" || arg === "-q");

  if (queryFlagIndex >= 0) {
    return argv[queryFlagIndex + 1];
  }

  return argv.filter((arg) => arg !== "--verbose").join(" ");
}

if (import.meta.url && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const query = getCliQuery(process.argv.slice(2));

  fetchShillaPrices(query)
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
