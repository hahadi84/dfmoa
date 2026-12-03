import { conditionalPricePattern, removeHiddenPriceNodes } from "../src/lib/guest-price.mjs";
import { load } from "cheerio";
import { fileURLToPath } from "node:url";
import { SITE_SERVICE_URL } from "./site-operator-url.mjs";

const SHINSEGAE_BASE_URL = "https://www.ssgdfs.com";
const SEARCH_PATH = "/kr/search/resultsTotal";
const ROBOTS_URL = `${SHINSEGAE_BASE_URL}/robots.txt`;
const USER_AGENT = `DFMOA/1.0 (+${SITE_SERVICE_URL})`;
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();
let robotsPromise = null;

function nowKstIso() {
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

  return `${formatter.format(new Date()).replace(" ", "T")}+09:00`;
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

function removeVolumeTerms(value) {
  return cleanText(value).replace(/\b\d+(?:\.\d+)?\s?(?:ml|g|kg|oz|cl|l)\b/gi, "").trim();
}

function getSearchUrl(query) {
  const params = new URLSearchParams({
    startCount: "0",
    offShop: "",
    suggestReSearchReq: "true",
    orReSearchReq: "true",
    query,
  });

  return `${SHINSEGAE_BASE_URL}${SEARCH_PATH}?${params.toString()}`;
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

  return attempts.slice(0, 10);
}

function getHeaders(extraHeaders = {}) {
  return {
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    "cache-control": "no-cache",
    pragma: "no-cache",
    "user-agent": USER_AGENT,
    ...extraHeaders,
  };
}

async function fetchWithTimeout(url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: getHeaders(init.headers),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  return response;
}

async function assertRobotsAllowed() {
  if (!robotsPromise) {
    robotsPromise = fetchWithTimeout(ROBOTS_URL)
      .then((response) => response.text())
      .then((robotsText) => {
        const disallowed = [];
        const allowed = [];
        let appliesToDfmoa = false;

        for (const rawLine of robotsText.split(/\r?\n/)) {
          const line = rawLine.trim();

          if (!line || line.startsWith("#")) {
            continue;
          }

          if (/^user-agent:/i.test(line)) {
            const agent = line.replace(/^user-agent:\s*/i, "").trim().toLowerCase();
            appliesToDfmoa = agent === "*" || agent === "dfmoa";
            continue;
          }

          if (!appliesToDfmoa) {
            continue;
          }

          if (/^allow:/i.test(line)) {
            allowed.push(line.replace(/^allow:\s*/i, "").trim());
          }

          if (/^disallow:/i.test(line)) {
            const value = line.replace(/^disallow:\s*/i, "").trim();

            if (value) {
              disallowed.push(value);
            }
          }
        }

        const blockedByDisallow = disallowed.some((path) => path === "/" || SEARCH_PATH.startsWith(path));
        const allowedByRule = allowed.some((path) => path === "/" || (path && SEARCH_PATH.startsWith(path)));

        return {
          checkedAt: nowKstIso(),
          crawlDelaySeconds: Number(robotsText.match(/crawl-delay:\s*(\d+)/i)?.[1] ?? 5),
          allowed: allowedByRule || !blockedByDisallow,
        };
      });
  }

  const robots = await robotsPromise;

  if (!robots.allowed) {
    throw new Error("robots_or_terms_restricted");
  }

  return robots;
}

function singleAmount(text, pattern) {
  const matches = [...text.matchAll(pattern)];
  return matches.length === 1 ? Number(matches[0][1].replaceAll(",", "")) || undefined : undefined;
}

function isSecurityChallenge(response, html) {
  return response.status === 406 || html.includes("/_fec_sbu/") || html.includes("Set-Cookie: FEC");
}

function isHardStopError(error) {
  return error === "cookie_or_login_required" || error === "robots_or_terms_restricted";
}

function resolveUrl(url) {
  const cleaned = cleanText(url);

  if (!cleaned || cleaned.startsWith("data:")) {
    return null;
  }

  if (cleaned.startsWith("//")) {
    return `https:${cleaned}`;
  }

  if (cleaned.startsWith("http")) {
    return cleaned;
  }

  if (cleaned.startsWith("/")) {
    return `${SHINSEGAE_BASE_URL}${cleaned}`;
  }

  return `${SHINSEGAE_BASE_URL}/${cleaned}`;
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

function scoreItem(item, query, product) {
  const haystack = normalizeText(`${item.brand} ${item.title}`);
  const compactHaystack = compactText(`${item.brand} ${item.title}`);
  const matchText = buildMatchText(product, query);
  const matchTokens = Array.from(new Set(getTokens(matchText))).filter((token) => token.length > 1);
  const volumeTokens = getVolumeTokens(product?.volume ?? query);
  const brandTokens = product ? [...getTokens(product.brand), ...getTokens(product.query).slice(0, 1)] : getTokens(query);
  let score = 0;

  if (volumeTokens.length && volumeTokens.every((token) => compactHaystack.includes(token))) {
    score += 35;
  }

  if (brandTokens.some((token) => haystack.includes(token) || compactHaystack.includes(token.replace(/\s+/g, "")))) {
    score += 25;
  }

  for (const token of matchTokens) {
    const compactToken = token.replace(/\s+/g, "");

    if (haystack.includes(token) || compactHaystack.includes(compactToken)) {
      score += token.length >= 4 ? 8 : 4;
    }
  }

  if (compactHaystack.includes(compactText(query))) {
    score += 30;
  }

  return score;
}

export function parseShinsegaeSearchHtml(html, query, product, fetchedAt, matchedVia = "original") {
  const $ = load(html);
  const items = [];

  removeHiddenPriceNodes($);
  $("a[href*='/kr/goos/view/']").each((index, element) => {
    const anchor = $(element);
    const card = anchor.closest("li, article");
    const root = card.length ? card : anchor.closest("section, div");
    if (conditionalPricePattern.test(root.text())) return;
    const spacedCard = root.clone();
    spacedCard.find("*").append(" ");
    const fullText = cleanText(spacedCard.text());
    const title =
      cleanText(root.find("[class*='name'], [class*='tit'], .goosNm, .productName, strong").first().text()) ||
      cleanText(anchor.text());
    const brand = cleanText(root.find("[class*='brand'], .brand, .brandNm, .txtBrand").first().text());
    const priceUsd = singleAmount(fullText, /\$\s*([\d,]+(?:\.\d+)?)/g);
    const priceKrw = singleAmount(fullText, /([\d,]+)\s*원/g);
    const href = anchor.attr("href");
    const imageUrl = resolveUrl(
      root.find("img").first().attr("data-src") ??
        root.find("img").first().attr("data-original") ??
        root.find("img").first().attr("src")
    );

    if (!href || !title || !brand || (!priceUsd && !priceKrw)) {
      return;
    }

    const item = {
      id: `shinsegae-${index + 1}`,
      title,
      brand,
      priceBasis: "guest",
      priceKrw: priceKrw ?? null,
      priceUsd: priceUsd ?? null,
      regularUsdPrice: null,
      discountRate: null,
      url: resolveUrl(href),
      imageUrl,
      matchScore: 0,
      fetchedAt,
      matched_via: matchedVia,
    };
    const score = scoreItem(item, query, product);

    if (score >= 30) {
      items.push({
        ...item,
        matchScore: score,
      });
    }
  });

  return items.sort((left, right) => right.matchScore - left.matchScore).slice(0, 3);
}

async function fetchShinsegaePricesOnce(query, options = {}, matchedVia = "original") {
  const trimmedQuery = cleanText(query);
  const fetchedAt = nowKstIso();
  const searchUrl = getSearchUrl(trimmedQuery);
  const cacheKey = `${trimmedQuery}::${options.product?.slug ?? ""}::${matchedVia}`;

  if (!trimmedQuery) {
    return {
      store: "shinsegae",
      query: trimmedQuery,
      searchUrl,
      items: [],
      fetchedAt,
      status: "error",
      error: "empty_query",
      matched_via: matchedVia,
    };
  }

  const cached = cache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  let queryAttempted = false;
  try {
    await assertRobotsAllowed();

    queryAttempted = true;
    const response = await fetchWithTimeout(searchUrl);
    const html = await response.text();

    if (isSecurityChallenge(response, html)) {
      const result = {
        store: "shinsegae",
        query: trimmedQuery,
        searchUrl,
        items: [],
        fetchedAt,
        status: "disabled_by_policy",
        error: "cookie_or_login_required",
        queryAttempted,
        matched_via: matchedVia,
      };

      cache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        result,
      });

      return result;
    }

    if (!response.ok) {
      throw new Error(`request_failed_${response.status}`);
    }

    const items = parseShinsegaeSearchHtml(html, trimmedQuery, options.product, fetchedAt, matchedVia);
    const result = {
      store: "shinsegae",
      query: trimmedQuery,
      searchUrl,
      items,
      fetchedAt,
      queryAttempted,
      status: items.length ? "ok" : "error",
      error: items.length ? undefined : "product_match_failed",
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
      store: "shinsegae",
      query: trimmedQuery,
      searchUrl,
      items: [],
      fetchedAt,
      queryAttempted,
      status: errorMessage === "robots_or_terms_restricted" ? "disabled_by_policy" : "error",
      matched_via: matchedVia,
      error:
        errorMessage.includes("Timeout") || errorMessage.includes("aborted")
          ? "timeout"
          : errorMessage,
    };
  }
}

export async function fetchShinsegaePrices(query, options = {}) {
  const attempts = buildQueryAttempts(query, options.product);
  const attemptedQueries = [];
  let lastResult = null;

  for (const attempt of attempts) {
    const result = await fetchShinsegaePricesOnce(attempt.query, options, attempt.matchedVia);
    if (result.queryAttempted) attemptedQueries.push(attempt.query);
    lastResult = result;

    if (result.status === "ok" && result.items.length) {
      return {
        ...result,
        attempted_queries: attemptedQueries,
      };
    }

    if (result.status === "disabled_by_policy" || isHardStopError(result.error)) {
      break;
    }
  }

  return {
    ...(lastResult ?? {
      store: "shinsegae",
      query: cleanText(query),
      searchUrl: getSearchUrl(query),
      items: [],
      fetchedAt: nowKstIso(),
      status: "error",
      error: "product_match_failed",
      matched_via: "original",
    }),
    query: cleanText(query),
    searchUrl: getSearchUrl(query),
    attempted_queries: attemptedQueries,
    error: lastResult?.error ?? "product_match_failed",
  };
}

export const shinsegaeCrawlerConfig = {
  userAgent: USER_AGENT,
  timeoutMs: REQUEST_TIMEOUT_MS,
  cacheTtlMs: CACHE_TTL_MS,
  crawlDelaySeconds: 5,
};

function getCliQuery(argv) {
  const queryFlagIndex = argv.indexOf("--query");

  if (queryFlagIndex >= 0) {
    return argv.slice(queryFlagIndex + 1).filter((arg) => !arg.startsWith("--")).join(" ");
  }

  return argv.filter((arg) => !arg.startsWith("--")).join(" ");
}

if (import.meta.url && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const query = getCliQuery(process.argv.slice(2));
  fetchShinsegaePrices(query)
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
      process.exitCode = 1;
    });
}
