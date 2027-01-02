import fs from "node:fs";
import { appendReviews } from "./append-reviews.mjs";
export { appendReviews };
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ExternalLink, Download } from "lucide-react";
import { loadSiteData, readSnapshot } from "./snapshot-prices.mjs";
import { reviewTarget, shillaReviewUrl, shinsegaeBrandUrl, shinsegaeDenied, validateReview } from "./price-review.mjs";
import { checkedLedger } from "../src/lib/review-policy.mjs";
import { compareUrgency, comparisonWindow } from "./price-priority.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";
import { formatObservationTime } from "../src/lib/observation-policy.mjs";

const file = "data/official-store-checks.json";
const shops = { lotte: "롯데", shinsegae: "신세계" };

// Generate identity fields only from previously verified targets. Keep old amounts and dates separate.
export function deskTargets(products, history, snapshotFor = readSnapshot, now = Date.now()) {
  const tasks = [];
  for (const product of products) {
    const raw = snapshotFor(product.id);
    const { stores: active, pairUntil, otherStoreDeadline, comparisonUntil, lostAt, reason } = comparisonWindow(product, raw, now, history);
    for (const store of Object.keys(shops)) {
      const last = history.filter(r => r.productId === product.id && r.store === store)
        .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0];
      const target = reviewTarget(product, store, last?.url);
      if (!target) continue;
      const id = target.id ?? store + "-" + target.code;
      if (!last || last.id !== id || last.url !== target.url || last.manufacturerRef !== target.ref ||
          (target.title && target.title !== last.title)) throw new Error(product.query + " · " + shops[store] + " 등록 정보 확인 필요");
      const identity = { productId: product.id, store, id, brand: last.brand, title: last.title,
        ...(target.ref && { manufacturerRef: target.ref }), url: target.url };
      const matches = raw?.productId === product.id && raw.productSlug === product.slug;
      const source = matches && filterVerifiedSnapshot(product, raw).sources?.[store];
      let prior = { checkedAt: last.checkedAt, soldOut: last.soldOut, priceKrw: last.soldOut ? null : last.priceKrw };
      for (const item of source?.items ?? []) {
        const checkedAt = item.fetchedAt ?? source.fetchedAt;
        if (item.priceKrw > 0 && Date.parse(checkedAt) > Date.parse(prior.checkedAt)) {
          prior = { checkedAt, soldOut: false, priceKrw: item.priceKrw };
        }
      }
      if (["sold_out", "stock_unverified"].includes(source?.error) && Date.parse(source.fetchedAt) > Date.parse(prior.checkedAt)) {
        prior = { checkedAt: source.fetchedAt, soldOut: source.error === "sold_out" };
      }
      const needsPair = active.size === 1 && !active.has(store);
      const detailDenied = store === "shinsegae" && shinsegaeDenied(product, raw);
      const deniedAt = detailDenied && Date.parse(source?.lastCheckedAt ?? source?.fetchedAt);
      tasks.push({ identity, query: product.query, shop: shops[store], code: target.code, prior,
        brandUrl: store === "shinsegae" ? shinsegaeBrandUrl(product.id) : undefined,
        detailDenied, needsReview: detailDenied && deniedAt > Date.parse(prior.checkedAt),
        reason, comparisonUntil, lostAt, inComparison: active.has(store),
        shillaUrl: reason ? shillaReviewUrl(product) : undefined,
        otherUntil: active.size >= 2 ? otherStoreDeadline(store) : null,
        needsPair, pairUntil: needsPair ? pairUntil : null });
    }
  }
  return tasks.sort((a, b) => compareUrgency(a, b) ||
    Number(b.needsPair) - Number(a.needsPair) ||
    Number(b.inComparison) - Number(a.inComparison) ||
    Date.parse(a.prior.checkedAt) - Date.parse(b.prior.checkedAt));
}

export function reviewBatch(rows, products, targets, now = Date.now()) {
  if (!Array.isArray(rows) || !rows.length) throw new Error("검토할 기록이 없습니다.");
  const seen = new Set();
  return rows.map(row => {
    const task = targets.find(t => t.identity.productId === row?.productId && t.identity.store === row?.store);
    if (!task || Object.entries(task.identity).some(([k, v]) => row[k] !== v)) throw new Error("등록 상품 정보가 다릅니다.");
    if (seen.has(task)) throw new Error(task.query + " · " + task.shop + " 중복 기록");
    seen.add(task);
    const keys = [...Object.keys(task.identity), "soldOut", "checkedAt",
      ...(row.soldOut ? [] : ["priceKrw", "priceUsd", "priceBasis"])];
    if (Object.keys(row).some(k => !keys.includes(k)) ||
        (!row.soldOut && !/^\d+(?:\.\d{1,2})?$/.test(String(row.priceUsd)))) throw new Error("확인값 형식 오류");
    validateReview(row, products.find(p => p.id === row.productId), now);
    if (new Date(row.checkedAt).toISOString() !== row.checkedAt ||
        Date.parse(row.checkedAt) <= Date.parse(task.prior.checkedAt)) throw new Error(task.query + " · 새 확인 시각이 필요합니다.");
    return row;
  }).sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));
}

export function renderDesk(targets) {
  const read = name => fs.readFileSync(new URL("./review-desk/" + name, import.meta.url), "utf8");
  const icon = glyph => renderToStaticMarkup(createElement(glyph, { size: 16, "aria-hidden": "true" }));
  return read("index.html").replace("/* style */", () => read("desk.css"))
    .replace("<!-- open -->", () => icon(ExternalLink)).replace("<!-- save -->", () => icon(Download))
    .replace("/* data */", () => JSON.stringify(targets).replaceAll("<", "\\u003c"))
    .replace("/* code */", () => read("amount.mjs") + "\n" + read("desk.mjs"));
}

function main(args) {
  const option = args[0] ?? "--out=.collector/price-desk.html";
  const match = /^--(out|check|apply)=(.+)$/.exec(option);
  if (args.length > 1 || !match) throw new Error("--out=파일.html 또는 --check=파일.json 또는 --apply=파일.json");
  const [, mode, name] = match;
  const original = fs.readFileSync(file, "utf8");
  const { products } = loadSiteData();
  const targets = deskTargets(products, JSON.parse(original));
  if (mode === "out") {
    if (!name.endsWith(".html")) throw new Error("HTML 파일 경로를 지정하세요.");
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, renderDesk(targets));
    console.log(targets.length + "건 · " + path.resolve(name));
    return;
  }
  const rows = reviewBatch(JSON.parse(fs.readFileSync(name, "utf8")), products, targets);
  const prior = JSON.parse(original);
  checkedLedger([...prior, ...rows], prior, products);
  for (const row of rows) console.log(shops[row.store], row.title, formatObservationTime(row.checkedAt), "KST",
    row.soldOut ? "품절" : "$" + row.priceUsd + " · " + row.priceKrw.toLocaleString("ko-KR") + "원");
  if (mode === "apply") appendReviews(file, original, rows);
  console.log(rows.length + (mode === "apply" ? "건 로컬 기록 추가 · 배포 없음" : "건 형식 검증 통과 · 원문 대조 필요 · 저장 없음"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main(process.argv.slice(2));
