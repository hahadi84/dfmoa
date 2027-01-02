import fs from "node:fs";
import { writeComparisonData } from "./write-comparison-data.mjs";
import { filterVerifiedSnapshot, getOfferMatchReason, retainProductImage, supportsOfferValidation } from "../src/lib/product-offer-validation.mjs";
import { buildVerifiedHistoryRecord } from './verified-price-history.mjs';
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import { fetchShillaPrices } from "./shilla-fetcher.mjs";
import { resolveSearchDemand, mergeSnapshotAfterFailure } from "./search-demand.mjs";

import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { recoveryStores, scheduledShilla } from "./price-recovery.mjs";
import { demandQueue, eveningPlan, morningPlan } from "./price-priority.mjs";
import { reportCollection, summarizeCollection } from "./price-diagnostics.mjs";
const collectRetailers = createRetailerCollector();
const collectShilla = scheduledShilla(fetchShillaPrices);

const ROOT_DIR = process.cwd();
const require = createRequire(import.meta.url);
const SITE_DATA_PATH = path.join(ROOT_DIR, "src/lib/site-data.ts");
const SHILLA_SEARCH_CACHE_PATH = path.join(ROOT_DIR, "data/shilla-search-cache.json");
const PRICE_DIR = path.join(ROOT_DIR, "data/prices");
const HISTORY_DIR = path.join(ROOT_DIR, "data/history");
const MANIFEST_PATH = path.join(PRICE_DIR, "manifest.json");
const LAST_ERROR_PATH = path.join(ROOT_DIR, "data/last-error.json");
const SEARCH_DEMAND_PATH = path.join(ROOT_DIR, "data/search-demand.json");
import { REQUIRED_TOTAL, CATEGORY_QUOTAS, CATEGORY_POOLS } from "./category-watchlist.mjs";

function loadSiteData() {
  const source = fs.readFileSync(SITE_DATA_PATH, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const sandbox = { exports: {}, require, console };

  vm.runInNewContext(js, sandbox, { filename: SITE_DATA_PATH });
  return sandbox.exports;
}

function loadShillaSearchCache() {
  if (!fs.existsSync(SHILLA_SEARCH_CACHE_PATH)) {
    return {};
  }

  return JSON.parse(fs.readFileSync(SHILLA_SEARCH_CACHE_PATH, "utf8"));
}

function dedupe(values) {
  return Array.from(new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean)));
}

function buildLookupQueries(product) {
  return dedupe([
    product.query,
    ...(product.aliases ?? []),
    product.displayName,
    `${product.brand} ${product.name} ${product.volume}`,
  ]).slice(0, 6);
}

function buildSourceRecord(result, sourceId) {
  return {
    store: sourceId,
    status: result.status,
    source_status: result.status,
    searchUrl: result.searchUrl,
    fetchedAt: result.fetchedAt,
    queryAttempted: result.queryAttempted,
    httpStatus: result.httpStatus,
      ...(result.categoryCheck && { categoryCheck: result.categoryCheck }),
    matched_via: result.matched_via ?? null,
    attempted_queries: result.attempted_queries ?? [result.query].filter(Boolean),
    items: result.items ?? [],
    error: result.error ?? null,
  };
}

function buildSnapshot(product, sourceResults) {
  const sources = Object.fromEntries(
    sourceResults.map((result) => [result.store, buildSourceRecord(result, result.store)])
  );
  const fetchedAt = sourceResults
    .map((result) => result.fetchedAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null;

  return {
    productId: product.id,
    productSlug: product.slug,
    categorySlug: product.categorySlug,
    query: product.query,
    fetchedAt,
    updatedAtLabel: fetchedAt ? `${fetchedAt.replace("T", " ").slice(0, 16)} 기준` : null,
    sources,
  };
}

function hasValidPrice(snapshot) {
  return Boolean(
    Object.values(snapshot?.sources ?? {}).some((source) =>
      source?.items?.some((item) => Number(item.priceKrw) > 0 || Number(item.priceUsd) > 0)
    )
  );
}

function normalizeQuotaGroup(categorySlug) {
  return Object.hasOwn(CATEGORY_QUOTAS, categorySlug) ? categorySlug : null;
}

function getPrimarySourceEntry(snapshot) {
  return Object.entries(snapshot?.sources ?? {}).find(([, source]) =>
    source?.items?.some((item) => Number(item.priceKrw) > 0 || Number(item.priceUsd) > 0)
  );
}

function buildErrorResult(sourceId, product, error) {
  const fetchedAt = new Date().toISOString();
  const searchUrl =
    sourceId === "lotte"
      ? `https://kor.lottedfs.com/kr/search?comSearchWord=${encodeURIComponent(product.query)}`
      : sourceId === "shinsegae"
        ? `https://www.ssgdfs.com/kr/search/resultsTotal?query=${encodeURIComponent(product.query)}`
        : `https://www.shilladfs.com/estore/kr/ko/search?text=${encodeURIComponent(product.query)}`;

  return {
    store: sourceId,
    query: product.query,
    searchUrl,
    fetchedAt,
    status: "error",
    items: [],
    error: error instanceof Error ? error.message : String(error ?? "unknown_error"),
    matched_via: "original",
    attempted_queries: buildLookupQueries(product),
  };
}

async function collectProduct(product, shillaSearchCache, stores) {
  const cachedQuery = shillaSearchCache[product.slug];
  const shillaProduct = cachedQuery
    ? {
        ...product,
        aliases: dedupe([product.query, ...(product.aliases ?? [])]),
      }
    : product;
  const results = [];
  if (!stores || stores.includes("shilla")) {
    const target = { ...shillaProduct, query: cachedQuery || product.query };
    try {
      results.push(await collectShilla(target));
    } catch (error) {
      results.push(buildErrorResult("shilla", target, error));
    }
  }
  return buildSnapshot(product, [...results, ...await collectRetailers(product, stores)]);
}

function appendHistory(product, snapshot) {
  fs.mkdirSync(HISTORY_DIR, { recursive: true });

  const filePath = path.join(HISTORY_DIR, `${snapshot.productId}.jsonl`);
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const record = buildVerifiedHistoryRecord(product, snapshot);
  if (!record) return;
  const records = fs.existsSync(filePath)
    ? fs
        .readFileSync(filePath, "utf8")
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .filter((item) => {
          const parsed = new Date(item.ts).getTime();
          return Number.isFinite(parsed) && parsed >= cutoff;
        })
    : [];

  records.push(record);

  while (Buffer.byteLength(records.map((item) => JSON.stringify(item)).join("\n") + "\n", "utf8") > 100 * 1024) {
    records.shift();
  }

  fs.writeFileSync(filePath, `${records.map((item) => JSON.stringify(item)).join("\n")}\n`);
}

function getSnapshotFailureReason(snapshot) {
  return Object.entries(snapshot.sources ?? {})
    .map(([sourceId, source]) => `${sourceId}:${source.error || source.status || "unknown"}`)
    .join(", ");
}

function writeLastError(failures, attemptedCount) {
  if (!failures.length) {
    if (fs.existsSync(LAST_ERROR_PATH)) {
      fs.unlinkSync(LAST_ERROR_PATH);
    }

    return;
  }

  fs.writeFileSync(
    LAST_ERROR_PATH,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        attemptedCount,
        failureCount: failures.length,
        failures,
      },
      null,
      2
    )}\n`
  );
}

function topUpSelectedWithFailures(selected, failures, productBySlug) {
  const selectedSlugs = new Set(selected.map((item) => item.productSlug));
  const selectedTotals = Object.fromEntries(Object.keys(CATEGORY_QUOTAS).map((group) => [group, 0]));

  for (const item of selected) {
    const group = normalizeQuotaGroup(item.categorySlug);

    if (group) {
      selectedTotals[group] += 1;
    }
  }

  const addFailure = (failure) => {
    if (selected.length >= REQUIRED_TOTAL || selectedSlugs.has(failure.productSlug)) {
      return;
    }

    const product = productBySlug.get(failure.productSlug);

    if (!product) {
      return;
    }

    selected.push({
      productId: product.id,
      productSlug: product.slug,
      categorySlug: product.categorySlug,
      sourceId: null,
      fetchedAt: null,
      priceKrw: null,
      priceUsd: null,
      error: failure.error,
    });
    selectedSlugs.add(product.slug);
    const group = normalizeQuotaGroup(product.categorySlug);

    if (group) {
      selectedTotals[group] += 1;
    }
  };

  for (const failure of failures) {
    const group = normalizeQuotaGroup(failure.categorySlug);

    if (group && selectedTotals[group] < CATEGORY_QUOTAS[group]) {
      addFailure(failure);
    }
  }

  for (const failure of failures) {
    addFailure(failure);
  }
}

function readSnapshot(id) {
  const file = path.join(PRICE_DIR, id + ".json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

export function readHistory(id) {
  const file = path.join(HISTORY_DIR, id + ".jsonl");
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").trim().split(/\r?\n/).flatMap(line => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

function saveSnapshot(product, snapshot) {
  const file = path.join(PRICE_DIR, product.id + ".json");
  const storedSnapshot = readSnapshot(product.id);
  const previous = storedSnapshot?.productId === product.id && storedSnapshot.productSlug === product.slug ? storedSnapshot : null;
  const merged = mergeSnapshotAfterFailure(previous, snapshot, product);
  const stored = retainProductImage(product, merged, previous);
  fs.writeFileSync(file, JSON.stringify(stored, null, 2) + "\n");
}

export function recordObservation(product, raw) {
  const snapshot = filterVerifiedSnapshot(product, raw);
  saveSnapshot(product, snapshot);
  // Append only fresh observations, never older or untouched stores from the merge.
  appendHistory(product, snapshot);
  return snapshot;
}

export { buildSnapshot, loadSiteData, readSnapshot };

function savedPriority(products) {
  if (!fs.existsSync(SEARCH_DEMAND_PATH)) return [];
  try {
    const demand = JSON.parse(fs.readFileSync(SEARCH_DEMAND_PATH, "utf8"));
    return demandQueue(products, demand, readSnapshot, Date.now(), readHistory);
  } catch (error) {
    console.warn("[snapshot] Cannot prioritize saved search demand. Using catalog order.", error.message);
    return [];
  }
}

async function recover(targets, cache) {
  const observations = [];
  for (const product of targets) {
    const stores = recoveryStores(product, readSnapshot(product.id));
    if (!stores.length) continue;
    const raw = await collectProduct(product, cache, stores);
    const skipped = {};
    for (const [store, source] of Object.entries(raw.sources)) {
      if (!source.queryAttempted) {
        skipped[store] = source;
        delete raw.sources[store];
      }
    }
    const verified = Object.keys(raw.sources).length ? recordObservation(product, raw) : raw;
    observations.push({ sources: { ...verified.sources, ...skipped } });
  }
  const summary = summarizeCollection(observations);
  if (summary.queried) writeComparisonData();
  reportCollection(summary);
}

async function main() {
  const { products } = loadSiteData();
  const evening = process.argv.includes("--recover");
  const urgentOnly = process.argv.includes("--urgent-only");
  const preview = process.argv.includes("--plan");
  if (urgentOnly && !evening) throw new Error("--urgent-only requires --recover");
  if (evening || preview) {
    const queue = savedPriority(products);
    const now = Date.now();
    const plan = evening ? eveningPlan(products, queue, readSnapshot, now, urgentOnly)
      : morningPlan(products, queue, readSnapshot, now);
    const { targets, comparisons } = plan;
    if (!preview) return recover(targets, loadShillaSearchCache());
    const rows = targets.map(product => ({
      product: product.query, id: product.id,
      priority: comparisons.get(product.slug)?.reason ?? queue.find(row => row.product.id === product.id)?.reason ?? "catalog",
      comparisonUntil: comparisons.get(product.slug)?.comparisonUntil
        ? new Date(comparisons.get(product.slug).comparisonUntil).toISOString() : undefined,
      refreshBy: plan.due?.has(product.slug) ? new Date(plan.due.get(product.slug)).toISOString() : undefined,
      stores: evening ? recoveryStores(product, readSnapshot(product.id), now) : undefined,
    })).filter(row => !evening || row.stores.length);
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  const shillaSearchCache = loadShillaSearchCache();
  const target = process.argv.find(arg => arg.startsWith("--product="))?.slice(10);
  if (target) {
    const product = products.find(item => item.slug === target);
    if (!product) throw new Error("Unknown product: " + target);
    const snapshot = recordObservation(product, await collectProduct(product, shillaSearchCache));
    writeComparisonData();
    console.log(JSON.stringify(snapshot, null, 2));
    return;
  }
  const productBySlug = new Map(products.map((product) => [product.slug, product]));
  const selected = [];
  const attempted = [];
  const observations = [];
  const failures = [];
  const rejectedOffers = [];
  const now = Date.now();
  const { origin, demand: searchDemand, error } = await resolveSearchDemand(async () => {
    const response = await fetch("https://www.dfmoa.com/api/search-demand", { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Search demand HTTP ${response.status}`);
    return response.json();
  }, () => JSON.parse(fs.readFileSync(SEARCH_DEMAND_PATH, "utf8")), productBySlug, now);
  if (error) console.warn(`[snapshot] Search demand unavailable: ${error.message}; using ${origin}.`);
  if (origin !== "saved") {
    const aggregate = searchDemand ?? { generatedAt: null, windowDays: 7, metric: "daily_tab_product_searches", products: [] };
    fs.writeFileSync(SEARCH_DEMAND_PATH, JSON.stringify(aggregate, null, 2) + "\n");
  }

  fs.mkdirSync(PRICE_DIR, { recursive: true });
  fs.mkdirSync(HISTORY_DIR, { recursive: true });

  const collect = async (product) => {
    attempted.push(product.slug);
    console.log(`[snapshot] ${product.categorySlug} ${product.slug}`);
    const raw = await collectProduct(product, shillaSearchCache);
    for (const [store, source] of Object.entries(raw.sources)) {
      const verified = filterVerifiedSnapshot(product, { sources: { [store]: source } });
      const accepted = new Set(verified.sources[store].items);
      for (const item of source.items ?? []) {
        if (!accepted.has(item)) rejectedOffers.push({ productId: product.id, categorySlug: product.categorySlug,
          store, sourceItemId: item.id ?? null, manufacturerRef: item.manufacturerRef, brand: item.brand ?? null, title: item.title,
          reason: getOfferMatchReason(product, item), observedAt: source.fetchedAt, sourceUrl: source.searchUrl });
      }
    }
    const snapshot = recordObservation(product, raw);
    observations.push(snapshot);
    const successful = hasValidPrice(snapshot);
    if (successful) {
      const [sourceId, source] = getPrimarySourceEntry(snapshot);
      selected.push({ productId: product.id, productSlug: product.slug, categorySlug: product.categorySlug,
        sourceId, fetchedAt: source.fetchedAt, priceKrw: source.items[0]?.priceKrw ?? null,
        priceUsd: source.items[0]?.priceUsd ?? null });
    } else {
      failures.push({ productId: product.id, productSlug: product.slug, categorySlug: product.categorySlug,
        error: getSnapshotFailureReason(snapshot) });
    }
    return successful;
  };

  const queue = searchDemand ? demandQueue(products, searchDemand, readSnapshot, now, readHistory) : [];
  const { targets, priority: priorityDemand, due } = morningPlan(products, queue, readSnapshot, now);
  for (const product of targets) await collect(product);

  // Within each quota prefer validated models due for a refresh. Rotate by
  // observation time so the same first forty don't starve the rest.
  const priority = new Map(products.map(product => {
    if (!supportsOfferValidation(product)) return [product.slug, Infinity];
    const prior = readSnapshot(product.id);
    return [product.slug, Date.parse(prior?.fetchedAt) || 0];
  }));
  const oldestFirst = (a, b) => (due.get(a) ?? Infinity) - (due.get(b) ?? Infinity) ||
    priority.get(a) - priority.get(b);
  for (const [group, quota] of Object.entries(CATEGORY_QUOTAS)) {
    let accepted = selected.filter((item) => item.categorySlug === group).length;

    for (const slug of [...CATEGORY_POOLS[group]].sort(oldestFirst)) {
      if (accepted >= quota || selected.length >= REQUIRED_TOTAL) {
        break;
      }

      const product = productBySlug.get(slug);

      if (!product || attempted.includes(slug)) {
        continue;
      }

      if (await collect(product)) accepted += 1;
    }
  }

  // An empty category must not consume a slot that could hold a verified price.
  for (const slug of [...priority.keys()].sort(oldestFirst)) {
    if (selected.length >= REQUIRED_TOTAL || priority.get(slug) === Infinity) break;
    if (!attempted.includes(slug)) await collect(productBySlug.get(slug));
  }
  topUpSelectedWithFailures(selected, failures, productBySlug);
  const selectedFailureCount = selected.filter((item) => !item.priceKrw && !item.priceUsd).length;
  const successfulSelectionCount = selected.length - selectedFailureCount;
  const manifest = {
    generatedAt: new Date().toISOString(),
    generatedAtKst: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date()),
    requiredTotal: REQUIRED_TOTAL,
    diagnostics: summarizeCollection(observations, due),
    searchDemandOrigin: origin,
    searchDemandGeneratedAt: searchDemand?.generatedAt ?? null,
    refreshDueSlugs: [...due.keys()],
    prioritizedSlugs: priorityDemand.map(row => row.product.slug),
    selectedCount: selected.length,
    attemptedCount: attempted.length,
    successfulCount: successfulSelectionCount,
    unpricedCount: failures.length,
    selectedWithoutPriceCount: selectedFailureCount,
    quotas: CATEGORY_QUOTAS,
    attempted,
    selected,
    failures,
  };

  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  // Keep mismatched titles for review, without publishing their unverified prices.
  fs.writeFileSync(path.join(ROOT_DIR, "data/category-collection-review.json"), `${JSON.stringify({ generatedAt: manifest.generatedAt, rejectedOffers }, null, 2)}\n`);
  writeComparisonData();
  writeLastError(failures, attempted.length);
  console.log(`[snapshot] selected ${selected.length}/${REQUIRED_TOTAL}`);
  const rate = attempted.length ? (100 * successfulSelectionCount / attempted.length).toFixed(1) + "%" : "n/a";
  console.log(`[snapshot] fresh ${successfulSelectionCount}/${attempted.length} (${rate}), unpriced ${failures.length}, selected without price ${selectedFailureCount}`);

  // CI reports a critical shortfall after recording comparisons and committing
  // any verified data. Local callers also get a failing exit status.
  const level = reportCollection(manifest.diagnostics, REQUIRED_TOTAL);
  if (level === "error" && !process.env.GITHUB_OUTPUT) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
