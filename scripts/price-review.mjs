import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSiteData } from "./snapshot-prices.mjs";
import { validateSearchDemand } from "./search-demand.mjs";
import { formatObservationTime, observationState, RECENT_OBSERVATION_MS } from "../src/lib/observation-policy.mjs";
import { preparePriceSnapshot, isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { shillaCollectionDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";

const stores = { shilla: "신라", shinsegae: "신세계", lotte: "롯데", hyundai: "현대" };

function officialLinks(product) {
  const word = encodeURIComponent(product.query).replaceAll("(", "%28").replaceAll(")", "%29");
  const urls = {
    shilla: shillaCollectionDetail(product.id)?.url ?? "https://www.shilladfs.com/estore/kr/ko/search?text=" + word,
    shinsegae: shinsegaeDetail(product.id)?.url ?? "https://www.ssgdfs.com/kr/search/resultsTotal?query=" + word,
    lotte: "https://kor.lottedfs.com/kr/search?comSearchWord=" + word,
    hyundai: "https://m.hddfs.com/shop/sr/searchResult.do?searchType=basic&searchTerm=" + word,
  };
  return Object.entries(urls).map(([key, url]) => "[" + stores[key] + "](" + url + ")").join(" · ");
}

export function reviewQueue(products, demand, snapshotFor, now = Date.now()) {
  const catalog = new Map(products.map(product => [product.slug, product]));
  const validated = validateSearchDemand(demand, catalog, now);
  return validated.products.map(({ productSlug, count }) => {
    const product = catalog.get(productSlug);
    const raw = snapshotFor(product.id);
    const snapshot = raw?.productId === product.id && raw.productSlug === product.slug
      ? raw : { productId: product.id, productSlug, sources: {} };
    const { sources } = preparePriceSnapshot(product, snapshot, now);
    const observations = Object.entries(sources).flatMap(([store, source]) =>
      (source.items ?? []).filter(item => item.priceKrw > 0).map(item => ({
        store, time: item.fetchedAt ?? source.fetchedAt,
      }))).filter(row => observationState(row.time, now) === "recent")
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    const latest = observations[0];
    const soldOut = Object.keys(sources).filter(store => sources[store].error === "sold_out" &&
      observationState(sources[store].fetchedAt, now) === "recent");
    return { product, count, latest, soldOut, expires: latest ? Date.parse(latest.time) + RECENT_OBSERVATION_MS : 0 };
  }).sort((a, b) => Number(!!a.latest) - Number(!!b.latest) || b.count - a.count ||
    a.expires - b.expires || a.product.slug.localeCompare(b.product.slug));
}

export function formatReview(queue, demand) {
  const lines = [
    "## 인기 상품 공식몰 확인 순서", "",
    "최근 7일 검색 집계 " + formatObservationTime(demand.generatedAt) + " KST · " +
      queue.length + "종 중 최근 72시간 가격 없음 " + queue.filter(row => !row.latest).length + "종",
    "",
    "가격이 없는 상품부터 검색 횟수순으로 정렬했습니다. 한 곳이 품절이어도 다른 판매처는 따로 확인합니다.",
    "로그인 전 단품 가격과 재고, 품번, 용량, 확인 시각을 대조하세요. 검색 결과가 비어 있으면 미확인으로 둡니다.",
    "",
    "| 상품 | 검색 | 최근 가격 확인 · KST | 해당 가격 만료 · KST | 공식몰 |",
    "|---|---:|---|---|---|",
  ];
  for (const { product, count, latest, soldOut, expires } of queue) {
    const state = latest ? stores[latest.store] + " " + formatObservationTime(latest.time) : "미확인";
    const notice = soldOut.map(store => " · " + stores[store] + " 품절").join("");
    lines.push("| " + product.query.replaceAll("|", "\\|") + " | " + count + " | " + state + notice +
      " | " + (expires ? formatObservationTime(new Date(expires).toISOString()) : "—") + " | " + officialLinks(product) + " |");
  }
  return lines.join("\n") + "\n";
}

// Preflight only. No collection, file writes, automatic approvals or history updates.
export function validateReview(row, product, now = Date.now()) {
  const detail = row.store === "shilla" ? shillaCollectionDetail(product?.id)
    : row.store === "shinsegae" && shinsegaeDetail(product?.id);
  if (!detail || row.productId !== product.id || row.url !== detail.url ||
      row.id !== row.store + "-" + (detail.sku ?? detail.code) || row.manufacturerRef !== detail.ref ||
      !isVerifiedProductOffer(product, row)) throw new Error("등록된 공식 상세 상품과 일치하지 않습니다.");
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(row.checkedAt) || Date.parse(row.checkedAt) > now ||
      observationState(row.checkedAt, now) !== "recent") throw new Error("실제 확인 시각과 시간대를 확인하세요.");
  if (row.soldOut === true) {
    if (row.priceKrw != null || row.priceUsd != null) throw new Error("품절에는 가격을 기록할 수 없습니다.");
  } else if (row.soldOut !== false || row.priceBasis !== "guest" ||
      !Number.isSafeInteger(row.priceKrw) || row.priceKrw <= 0 || !Number.isFinite(row.priceUsd) || row.priceUsd <= 0) {
    throw new Error("재고와 로그인 전 원화·달러 가격을 확인하세요.");
  }
}

const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
function main() {
  const { products } = loadSiteData();
  const input = process.argv.find(arg => arg.startsWith("--check="));
  if (input) {
    const row = read(input.slice("--check=".length));
    validateReview(row, products.find(p => p.id === row.productId));
    console.log("상품과 기록 형식 검증 통과 · 가격 원문 대조와 승인 필요 · 저장 없음");
    return;
  }
  const demand = read("data/search-demand.json");
  if (!demand.generatedAt) {
    console.warn("::warning::검색 집계가 없어 이번 확인 목록을 생략했습니다.");
    return;
  }
  const queue = reviewQueue(products, demand, id => {
    const file = "data/prices/" + id + ".json";
    return fs.existsSync(file) ? read(file) : null;
  });
  const report = formatReview(queue, demand);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
