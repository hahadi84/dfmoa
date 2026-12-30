import fs from "node:fs";
import { SHINSEGAE_BEAUTY, SHINSEGAE_LIQUOR } from "../src/lib/shinsegae-product-details.mjs";

const stores = { shilla: "신라", shinsegae: "신세계", lotte: "롯데", hyundai: "현대" };

function outcome(source) {
  const { status, error, queryAttempted, items } = source;
  if (status === "disabled_by_policy" || error === "robots_or_terms_restricted") return "policy";
  // A cached denial is copied to later targets. It is not another HTTP response.
  if (queryAttempted === false) {
    if (error === "detail_paused") return "detailPaused";
    if (/^(?:search_paused|request_failed_(401|403|406))$/.test(error)) return "searchPaused";
    return "otherSkip";
  }
  if (queryAttempted !== true) return "unknown";
  const code = source.httpStatus ?? Number(/^(?:HTTP |request_failed_)(\d{3})$/.exec(error)?.[1]);
  if ([401, 403, 406, 429].includes(code)) return "http" + code;
  if (status === "ok" && items?.some(item => item.priceBasis === "guest" &&
      (item.priceKrw > 0 || item.priceUsd > 0) && !item.observationMethod)) return "fresh";
  if (error === "sold_out") return "soldOut";
  if (error === "stock_unverified") return "stockUnverified";
  if (error === "listing_not_featured") return "notListed";
  if (error === "product_match_failed") return "mismatch";
  return "otherFailure";
}

// Feed only this run's verified results, before retention or manual checks.
// One product can use several requests or share a listing with another product.
export function summarizeCollection(snapshots, due) {
  const summary = { targets: snapshots.length, queried: 0, fresh: 0, stores: {} };
  if (due) summary.refresh = { candidates: due.size, queried: 0, fresh: 0 };
  for (const { productSlug, sources } of snapshots) {
    let queried = false, fresh = false;
    for (const [id, source] of Object.entries(sources)) {
      const row = summary.stores[id] ??= { targets: 0, queried: 0, fresh: 0 };
      row.targets++;
      if (source.queryAttempted === true) {
        row.queried++;
        queried = true;
      }
      const key = outcome(source);
      const page = source.categoryCheck;
      if (id === "shinsegae" && [SHINSEGAE_BEAUTY, SHINSEGAE_LIQUOR].includes(page?.url)) {
        const label = page.url === SHINSEGAE_BEAUTY ? "뷰티" : "주류";
        const categories = row.categories ??= {};
        const entry = categories[label] ??= { httpStatus: page.httpStatus, error: page.error, fresh: 0 };
        if (key === "fresh" && source.items.some(item => item.priceEvidenceUrl === page.url)) entry.fresh++;
      }
      row[key] = (row[key] ?? 0) + 1;
      if (key === "fresh") fresh = true;
    }
    if (queried) summary.queried++;
    if (fresh) summary.fresh++;
    if (due?.has(productSlug)) {
      if (queried) summary.refresh.queried++;
      if (fresh) summary.refresh.fresh++;
    }
  }
  return summary;
}

export function collectionLevel({ targets, fresh }, required) {
  if (!required) return targets && !fresh ? "warning" : "ok";
  if (!fresh || (required > 1 && fresh === 1)) return "error";
  return fresh < required ? "warning" : "ok";
}

export function collectionReport(summary, required) {
  const { targets, queried, fresh } = summary;
  const lines = [
    "## " + (required ? "일일 가격 수집" : "저녁 가격 재확인"),
    "",
    "대상 " + targets + "개 · 조회 " + queried + "개 · 이번에 가격 확인 " + fresh + "개" +
      (required ? " · 목표 " + required + "개" : ""),
    "",
    "상품 수 기준입니다. 여러 상품이 같은 목록을 사용할 수 있습니다. 이전 가격과 수동 확인 기록은 신규 집계에서 제외합니다.",
    "",
    "| 면세점 | 대상 | 조회 | 가격 확인 | 403 | 406 | 401 | 429 | 검색 중단 | 상세 중단 | 정책 제외 | 품절 | 재고 불명 | 목록 미노출 | 검증 실패 | 기타 생략 | 기타 실패·미상 |",
    "|---" + "|---:".repeat(16) + "|",
  ];
  for (const [id, name] of Object.entries(stores)) {
    const row = summary.stores[id];
    if (!row) continue;
    const counts = [row.targets, row.queried, row.fresh, row.http403, row.http406, row.http401, row.http429,
      row.searchPaused, row.detailPaused, row.policy, row.soldOut, row.stockUnverified, row.notListed,
      row.mismatch, row.otherSkip, (row.otherFailure ?? 0) + (row.unknown ?? 0)];
    lines.push("| " + name + " | " + counts.map(n => n ?? 0).join(" | ") + " |");
  }
  if (summary.refresh) {
    const { candidates, queried, fresh } = summary.refresh;
    lines.push("", "36시간 내 만료 예정 " + candidates + "종 · 실제 조회 " + queried +
      "종 · 새 가격 확인 " + fresh + "종 · 미갱신 " + (candidates - fresh) + "종");
  }
  const categories = summary.stores.shinsegae?.categories ?? {};
  for (const [label, page] of Object.entries(categories)) {
    const status = page.httpStatus ? "HTTP " + page.httpStatus : "조회 불가";
    const reason = page.error === "price_page_format" ? " · 가격 목록 미확인" :
      page.error === "robots_or_terms_restricted" ? " · 정책 제외" : "";
    lines.push("", "신세계 " + label + " 목록 · " + status + reason + " · 해당 목록에서 가격 확인 " + page.fresh + "종");
  }
  return lines.join("\n") + "\n";
}

export function reportCollection(summary, required) {
  const report = collectionReport(summary, required);
  const level = collectionLevel(summary, required);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
  if (level !== "ok") console.warn("::" + level + "::" + report.split("\n")[2]);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "collection_level=" + level + "\n");
  return level;
}
