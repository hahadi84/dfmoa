import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appendReviews } from "./append-reviews.mjs";
import { loadSiteData, readHistory } from "./snapshot-prices.mjs";
import { compareUrgency, comparisonWindow, demandQueue, prioritizedDemand } from "./price-priority.mjs";
import { formatObservationTime } from "../src/lib/observation-policy.mjs";
import { checkedLedger, reviewTarget, validateReview } from "../src/lib/review-policy.mjs";
export { reviewTarget, validateReview };
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";

const stores = { shilla: "신라", shinsegae: "신세계", lotte: "롯데", hyundai: "현대" };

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

export function shillaReviewUrl(product) {
  return reviewTarget(product, "shilla")?.url ??
    "https://www.shilladfs.com/estore/kr/ko/search?text=" + encodeURIComponent(product.query).replaceAll("(", "%28").replaceAll(")", "%29");
}

export function comparisonReview(products, snapshotFor, now = Date.now()) {
  const lines = [];
  const risks = [];
  const goal = 10;
  let current = 0, expiring = 0;
  const kst = time => formatObservationTime(new Date(time).toISOString()) + " KST";
  for (const product of products) {
    const raw = snapshotFor(product.id);
    const window = comparisonWindow(product, raw, now);
    const { stores: active, pairUntil, reason, comparisonUntil, lostAt } = window;
    if (active.size >= 2) current++;
    if (reason === "comparison_expiring") expiring++;
    const targets = ["shinsegae", "lotte"].filter(store => reviewTarget(product, store));
    if (reason) {
      const state = window.active.map(row => stores[row.store] + " " + formatObservationTime(row.time)).join(" / ");
      const deadline = comparisonUntil !== null ? kst(comparisonUntil) + " 비교 만료 예정"
        : lostAt !== null ? kst(lostAt) + " 비교 만료" : "판매처 확인 시각 차이 24시간 초과";
      const action = pairUntil ? kst(pairUntil) + "까지 다른 판매처 확인" : "두 곳 모두 재확인";
      const links = officialLinks(product, new Set(["shilla", ...targets, ...active]));
      risks.push({ ...window, text: "- " + product.query + " · " + deadline + " · " +
        (state || "현재 공개가 없음") + " · " + action + " · " + links });
      continue;
    }
    if (!targets.length) continue;
    if (active.size !== 1) continue;
    const [only] = active;
    const missing = ["shilla", ...targets].filter(store => store !== only);
    const links = missing.map(store => {
      const url = reviewTarget(product, store)?.url ?? shillaReviewUrl(product);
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
  return ["## 복수 면세점 비교 " + current + "종 / 목표 " + goal + "종", "",
    kst(now) + " 기준 · 목표까지 " + Math.max(0, goal - current) + "종 · 24시간 안에 " +
      expiring + "종 만료 예정 · 갱신이 없으면 " + (current - expiring) + "종 유지", "",
    "### 만료 임박과 재확인 목록", "",
    "같은 규격의 로그인 전 단품 가격과 재고를 확인하세요. 한 곳만 갱신하면 확인 시차가 24시간을 넘어 비교가 끊길 수 있습니다.",
    "시각은 한국 시간입니다. 접근 제한, 품절, 미확인은 새 가격으로 기록하지 않습니다.", "",
    ...(risks.length ? risks.sort(compareUrgency).map(row => row.text) : ["해당 상품 없음"]), "",
    "### 한 곳만 확인된 추가 후보 " + lines.length + "종", "",
    "가격이 한 곳만 남은 등록 상품입니다. 같은 단품의 구매 가능 여부와 24시간 이내 표시가를 대조하세요.",
    ...lines.sort((a, b) => a.order - b.order).map(line => line.text), ""].join("\n");
}

function officialLinks(product, include) {
  const word = encodeURIComponent(product.query).replaceAll("(", "%28").replaceAll(")", "%29");
  const urls = {
    shilla: shillaReviewUrl(product),
    shinsegae: shinsegaeDetail(product.id)?.url ?? "https://www.ssgdfs.com/kr/search/resultsTotal?query=" + word,
    lotte: "https://kor.lottedfs.com/kr/search?comSearchWord=" + word,
    hyundai: "https://m.hddfs.com/shop/sr/searchResult.do?searchType=basic&searchTerm=" + word,
  };
  return Object.entries(urls).filter(([key]) => !include || include.has(key)).map(([key, url]) =>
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

const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
function main() {
  const { products } = loadSiteData();
  const input = process.argv.find(arg => /^--(check|apply)=/.test(arg));
  if (input) {
    if (process.argv.length !== 3) throw new Error("검토 파일을 하나만 지정하세요.");
    const data = read(input.slice(input.indexOf("=") + 1));
    const rows = Array.isArray(data) ? data : [data];
    if (!rows.length) throw new Error("검토할 기록이 없습니다.");
    const seen = new Set();
    for (const row of rows) {
      validateReview(row, products.find(p => p.id === row.productId));
      const key = row.productId + "/" + row.store;
      if (seen.has(key)) throw new Error("판매처별 중복 기록 " + key);
      seen.add(key);
    }
    const file = "data/official-store-checks.json";
    const source = fs.readFileSync(file, "utf8");
    const prior = JSON.parse(source);
    checkedLedger([...prior, ...rows], prior, products);
    if (input.startsWith("--apply=")) {
      appendReviews(file, source, rows);
      console.log(rows.length + "건 로컬 승인 기록 추가 · 원격 반영 없음");
      return;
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
  if (process.argv.includes("--comparisons")) return;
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
