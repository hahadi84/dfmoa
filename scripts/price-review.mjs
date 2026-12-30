import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSiteData, readHistory } from "./snapshot-prices.mjs";
import { comparisonWindow, demandQueue, prioritizedDemand } from "./price-priority.mjs";
import { formatObservationTime, observationState } from "../src/lib/observation-policy.mjs";
import { isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { shillaCollectionDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";

const stores = { shilla: "신라", shinsegae: "신세계", lotte: "롯데", hyundai: "현대" };

// Review targets only. Never make automated requests to these search pages.
const bottleSearches = {
  p25: { lotte: "발렌타인 21년 700ml", shinsegae: "발렌타인 21년" },
  p26: { lotte: "조니워커 블루 라벨 750ml", shinsegae: "조니워커 블루라벨" },
  p29: { lotte: "로얄살루트 21년 더 시그니처 블렌드 700ml", shinsegae: "로얄살루트 21년" },
};

const lotteListings = {
  p1: { code: "20000521463", ref: "1105042" },
  p12: { code: "10002012173", ref: "107360" },
  p17: { code: "20000729161", ref: "PG5401" },
};

export function reviewTarget(product, store) {
  if (store === "shilla") return shillaCollectionDetail(product.id);
  if (!["lotte", "shinsegae"].includes(store)) return;
  const lotte = store === "lotte";
  const bottle = bottleSearches[product.id];
  if (bottle) {
    const url = lotte ? "https://kor.lottedfs.com/kr/search?comSearchWord=" + encodeURIComponent(product.query)
      : "https://www.ssgdfs.com/kr/search/total?query=" + encodeURIComponent(bottle.shinsegae);
    return { url, id: "review-" + product.id + "-" + store, title: lotte ? bottle.lotte : product.query };
  }
  if (lotte && Object.hasOwn(lotteListings, product.id)) {
    const listing = lotteListings[product.id];
    return { ...listing, url: "https://kor.lottedfs.com/kr/product/productDetail?prdNo=" + listing.code };
  }
  if (store === "shinsegae") return shinsegaeDetail(product.id);
}

// Navigation only. Brand pages are never submitted as evidence for a detail review.
export function shinsegaeBrandUrl(id) {
  if (["p116", "p117", "p118"].includes(id)) return "https://www.ssgdfs.com/kr/dispctg/brand/DIPTYQUE";
  if (id === "p20") return "https://www.ssgdfs.com/kr/dispctg/brand/kiehls";
}

export function shinsegaeDenied(product, raw) {
  const source = raw?.sources?.shinsegae;
  const detail = shinsegaeDetail(product.id);
  return !!detail && raw?.productId === product.id && raw.productSlug === product.slug &&
    source?.queryAttempted === true && source.searchUrl === detail.url &&
    source.status === "error" && source.error === "request_failed_406";
}

export function comparisonReview(products, snapshotFor, now = Date.now()) {
  const lines = [];
  for (const product of products) {
    const targets = ["shinsegae", "lotte"].filter(store => reviewTarget(product, store));
    if (!targets.length) continue;
    const raw = snapshotFor(product.id);
    const { stores: active, pairUntil } = comparisonWindow(product, raw, now);
    if (active.size !== 1) continue;
    const [only] = active;
    const missing = ["shilla", ...targets].filter(store => store !== only);
    const links = missing.map(store => {
      const url = reviewTarget(product, store)?.url ??
        "https://www.shilladfs.com/estore/kr/ko/search?text=" + encodeURIComponent(product.query);
      return "[" + stores[store] + "](" + url + ")";
    });
    const brandUrl = missing.includes("shinsegae") && shinsegaeBrandUrl(product.id);
    if (brandUrl) links.push("[신세계 브랜드관](" + brandUrl + ")");
    if (missing.includes("shinsegae") && shinsegaeDenied(product, raw)) {
      const { code, ref } = shinsegaeDetail(product.id);
      links.push("신세계 상세 406 · 상품 코드 " + code + " · 품번 " + ref);
    }
    const deadline = pairUntil ? formatObservationTime(new Date(pairUntil).toISOString()) + " KST까지 다른 한 곳 확인"
      : "24시간 경과 · 두 곳 모두 재확인";
    lines.push({ order: pairUntil ?? Infinity,
      text: "- " + product.query + " · " + stores[only] + "만 확인 · " + deadline + " · " + links.join(" · ") });
  }
  return ["## 복수 면세점 비교 복구 후보 " + lines.length + "종", "",
    "가격이 한 곳만 남은 등록 상품입니다. 같은 단품의 구매 가능 여부와 24시간 이내 표시가를 대조하세요.",
    ...lines.sort((a, b) => a.order - b.order).map(line => line.text), ""].join("\n");
}

function officialLinks(product) {
  const word = encodeURIComponent(product.query).replaceAll("(", "%28").replaceAll(")", "%29");
  const urls = {
    shilla: shillaCollectionDetail(product.id)?.url ?? "https://www.shilladfs.com/estore/kr/ko/search?text=" + word,
    shinsegae: shinsegaeDetail(product.id)?.url ?? "https://www.ssgdfs.com/kr/search/resultsTotal?query=" + word,
    lotte: "https://kor.lottedfs.com/kr/search?comSearchWord=" + word,
    hyundai: "https://m.hddfs.com/shop/sr/searchResult.do?searchType=basic&searchTerm=" + word,
  };
  return Object.entries(urls).map(([key, url]) =>
    "[" + stores[key] + "](" + (reviewTarget(product, key)?.url ?? url) + ")").join(" · ");
}

export function reviewQueue(products, demand, snapshotFor, now = Date.now(), historyFor) {
  return prioritizedDemand(demandQueue(products, demand, snapshotFor, now, historyFor), { includeManual: true });
}

export function formatReview(queue, demand) {
  const labels = { expiring: "24시간 내 만료", expired: "최근 만료", missing: "미확인", current: "가격 있음" };
  const expiring = queue.filter(row => row.reason === "expiring").length;
  const expired = queue.filter(row => row.reason === "expired").length;
  const lines = [
    "## 인기 상품 공식몰 확인 순서", "",
    "최근 7일 검색 집계 " + formatObservationTime(demand.generatedAt) + " KST · " +
      queue.length + "종 중 최근 72시간 가격 없음 " + queue.filter(row => !row.latest).length + "종",
    "",
    expiring || expired
      ? "24시간 이내 만료 예정 " + expiring + "종과 지난 72시간 내 만료 " + expired + "종을 먼저 확인합니다."
      : "24시간 내 만료 예정이거나 지난 72시간 안에 가격이 만료된 상품이 없습니다.",
    "한 곳이 품절이어도 다른 판매처는 따로 확인합니다. 만료된 기록은 순서에만 반영합니다.",
    "로그인 전 단품 가격과 재고, 품번, 용량, 확인 시각을 대조하세요. 검색 결과가 비어 있으면 미확인으로 둡니다.",
    "",
    "| 상품 | 검색 | 확인 사유 | 최근 가격 확인 (한국 시간) | 가격 만료 (한국 시간) | 공식몰 |",
    "|---|---:|---|---|---|---|",
  ];
  for (const { product, count, latest, soldOut, expires, reason } of queue) {
    const state = latest ? stores[latest.store] + " " + formatObservationTime(latest.time) : "미확인";
    const notice = soldOut.map(store => " · " + stores[store] + " 품절").join("");
    lines.push("| " + product.query.replaceAll("|", "\\|") + " | " + count + " | " + labels[reason] + " | " + state + notice +
      " | " + (expires ? formatObservationTime(new Date(expires).toISOString()) : "—") + " | " + officialLinks(product) + " |");
  }
  return lines.join("\n") + "\n";
}

// Preflight only. No collection, file writes, automatic approvals or history updates.
export function validateReview(row, product, now = Date.now()) {
  const detail = product && reviewTarget(product, row.store);
  if (!detail || row.productId !== product.id || row.url !== detail.url ||
      row.id !== (detail.id ?? row.store + "-" + (detail.sku ?? detail.code)) || row.manufacturerRef !== detail.ref ||
      (detail.title && row.title !== detail.title) ||
      !isVerifiedProductOffer(product, row)) throw new Error("등록된 공식 상품과 일치하지 않습니다.");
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
    const data = read(input.slice("--check=".length));
    const rows = Array.isArray(data) ? data : [data];
    if (!rows.length) throw new Error("검토할 기록이 없습니다.");
    const seen = new Set();
    for (const row of rows) {
      validateReview(row, products.find(p => p.id === row.productId));
      const key = row.productId + "/" + row.store;
      if (seen.has(key)) throw new Error("판매처별 중복 기록 " + key);
      seen.add(key);
    }
    console.log(rows.length + "건 상품과 기록 형식 검증 통과 · 가격 원문 대조와 승인 필요 · 저장 없음");
    return;
  }
  const snapshotFor = id => {
    const file = "data/prices/" + id + ".json";
    return fs.existsSync(file) ? read(file) : null;
  };
  const comparison = comparisonReview(products, snapshotFor);
  console.log(comparison);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, comparison);
  const demand = read("data/search-demand.json");
  if (!demand.generatedAt) {
    console.warn("::warning::검색 집계가 없어 이번 확인 목록을 생략했습니다.");
    return;
  }
  const queue = reviewQueue(products, demand, snapshotFor, Date.now(), readHistory);
  const report = formatReview(queue, demand);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
