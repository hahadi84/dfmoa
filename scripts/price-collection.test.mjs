import assert from "node:assert/strict";
import test from "node:test";
import { inspectShillaDetail } from "./shilla-detail.mjs";
import { recoveryStores, scheduledShilla } from "./price-recovery.mjs";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";
import { collectionLevel, collectionReport, summarizeCollection } from "./price-diagnostics.mjs";
import { reviewQueue, validateReview } from "./price-review.mjs";
import { shillaCollectionDetail } from "../src/lib/shinsegae-product-details.mjs";
import { hasPublicPriceEvidence, retainProductImage } from "../src/lib/product-offer-validation.mjs";
import { RECENT_OBSERVATION_MS } from "../src/lib/observation-policy.mjs";
import { applyStoreChecks } from "../src/lib/store-checks.mjs";

const product = { id: "p10", slug: "byredo-blanche-100ml", brand: "Byredo", volume: "100ml", query: "바이레도 블랑쉬 100ml" };
const detail = shillaCollectionDetail(product.id);
const time = "2026-12-22T06:00:00Z";
const now = Date.parse(time);
const at = ms => new Date(now + ms).toISOString();
const html = '<div class="pro_detail"><div class="pro_info">' +
  '<div class="brand-info"><b class="bname-ko">바이레도</b></div><p class="info_name">Blanche EDP 100ML</p>' +
  '<div class="pro_price_offer"><div class="pro_offer_group2"><div class="offer_cont">' +
  '<span class="dollar">$253</span><span class="local">(339,247원)</span></div></div></div></div></div>' +
  '<div class="product_info_number"><ul class="product_number">' +
  '<li><b class="number_title">REF.NO</b><span class="number_text">65204847</span></li>' +
  '<li><b class="number_title">SKU.NO</b><span class="number_text">163113000265</span></li></ul></div>' +
  '<div class="pro_top_btnarea"><div class="pro_total_info code5495371">' +
  '<div class="total_sum"></div></div><button>바로구매</button></div>';
const inspect = value => inspectShillaDetail(value, product, time);
const item = inspect(html).item;
const snapshot = source => ({ productId: product.id, productSlug: product.slug, sources: {
  shilla: { store: "shilla", status: "ok", queryAttempted: true, searchUrl: detail.url,
    items: [item], fetchedAt: time, ...source },
} });

test("only an in-stock exact variant with a single guest price can enter the direct feed", () => {
  assert.equal(item.priceKrw, 339247);
  assert.equal(item.url, "https://www.shilladfs.com/estore/kr/ko/p/5495371");
  assert.equal(hasPublicPriceEvidence(product.id, "shilla", item), true);
  assert.equal(hasPublicPriceEvidence(product.id, "shilla", { ...item, priceEvidenceUrl: detail.url + "1" }), false);
  for (const changed of [html.replace(detail.ref, "other"), html.replace(detail.sku, "other"),
    html.replace("100ML", "50ML"), html.replace("$253", "회원가 $253"),
    html.replace("$253", "$253</span><span class='dollar'>$170")]) assert.equal(inspect(changed).error, "product_match_failed");
  for (const changed of [html.replace("바로구매", ""), html.replace("code5495371", "code123"),
    html.replace("total_sum", "absent")]) assert.equal(inspect(changed).error, "stock_unverified");
  const sold = '<div class="sold_out">일시품절</div>';
  assert.equal(inspect(html.replace('<div class="total_sum">', sold)).error, "sold_out");
  assert.deepEqual(inspect(html + sold).item, item);
});

test("search migration keeps the same SKU and image, without renewing the timestamp or reviving a sold-out price", () => {
  const priorItem = { ...item, priceEvidenceUrl: undefined, url: "https://www.shilladfs.com/estore/kr/ko/search?text=Blanche",
    imageUrl: "https://image1.shilladfs.com/1.jpg" };
  const prior = snapshot({ items: [priorItem], searchUrl: priorItem.url });
  const fail = (error, ms, attempted = true) => snapshot({ status: "error", error, items: [],
    fetchedAt: at(ms), queryAttempted: attempted });
  const denied = mergeSnapshotAfterFailure(prior, fail("HTTP 403", 1000), product);
  assert.equal(denied.sources.shilla.items[0].fetchedAt, time);
  const paused = mergeSnapshotAfterFailure(denied, fail("detail_paused", 2000, false), product);
  assert.equal(paused.sources.shilla.lastCheckedAt, at(1000));
  assert.equal(paused.sources.shilla.pausedAt, at(2000));
  const expired = fail("detail_paused", RECENT_OBSERVATION_MS + 1, false);
  assert.deepEqual(mergeSnapshotAfterFailure(paused, expired, product).sources.shilla.items, []);
  const sold = mergeSnapshotAfterFailure(prior, fail("sold_out", 3000), product);
  assert.deepEqual(sold.sources.shilla.items, []);
  assert.equal(retainProductImage(product, sold, prior).productImage.imageUrl, priorItem.imageUrl);
  const wrong = snapshot({ items: [{ ...priorItem, id: "shilla-9999" }] });
  assert.deepEqual(mergeSnapshotAfterFailure(wrong, fail("HTTP 403", 2000), product).sources.shilla.items, []);
  const reviewed = applyStoreChecks({ ...sold, productId: "p15" }, now + 4000);
  assert.equal(reviewed.sources.shilla.error, "sold_out");
});

test("detail circuit breaker leaves searches independent and waits for the recovery window", async () => {
  let calls = 0;
  const collect = scheduledShilla(async () => {
    calls++;
    return { status: "error", error: "HTTP 403", queryAttempted: true };
  });
  for (const id of ["p10", "p3", "p15"]) await collect({ ...product, id });
  const paused = await collect(product);
  assert.equal(paused.error, "detail_paused");
  assert.equal(paused.queryAttempted, false);
  await collect({ ...product, id: "p13" });
  assert.equal(calls, 4);
  const result = snapshot({ ...paused, fetchedAt: time });
  assert.deepEqual(recoveryStores(product, result, now + 3600000), []);
  assert.deepEqual(recoveryStores(product, result, now + 7 * 3600000), ["shilla"]);
});

test("expiry summary includes unreached candidates and never credits pauses or carried prices", () => {
  const due = new Set(["renewed", "denied", "paused", "unreached"]);
  const summary = summarizeCollection([
    { ...snapshot(), productSlug: "renewed" },
    { ...snapshot({ status: "error", error: "HTTP 403" }), productSlug: "denied" },
    { ...snapshot({ status: "error", queryAttempted: false, error: "detail_paused" }), productSlug: "paused" },
    { ...snapshot(), productSlug: "other" },
  ], due);
  assert.deepEqual(summary.refresh, { candidates: 4, queried: 2, fresh: 1 });
  assert.match(collectionReport(summary, 40), /36시간 내 만료 예정 4종 · 실제 조회 2종 · 새 가격 확인 1종 · 미갱신 3종/);
  assert.doesNotMatch(collectionReport(summarizeCollection([])), /36시간/);
});

test("summaries distinguish blocked queries, cached skips, policy and carried prices", () => {
  const summary = summarizeCollection([
    { sources: { ...snapshot().sources, shinsegae: { status: "error", queryAttempted: true, error: "request_failed_406" } } },
    { sources: { ...snapshot({ status: "error", error: "HTTP 403" }).sources,
      shinsegae: { status: "error", queryAttempted: false, error: "request_failed_406" } } },
    { sources: { ...snapshot({ status: "error", queryAttempted: false, error: "detail_paused" }).sources,
      lotte: { status: "disabled_by_policy", queryAttempted: false } } },
  ]);
  assert.deepEqual([summary.targets, summary.queried, summary.fresh], [3, 2, 1]);
  assert.deepEqual(summary.stores.shinsegae, { targets: 2, queried: 1, fresh: 0, http406: 1, searchPaused: 1 });
  assert.equal(summary.stores.shilla.detailPaused, 1);
  assert.equal(summary.stores.shilla.http403, 1);
  assert.equal(summary.stores.lotte.policy, 1);
  assert.match(collectionReport(summary, 40), /대상 3개 · 조회 2개/);
  assert.equal(collectionLevel(summary, 40), "error");
  assert.equal(collectionLevel({ fresh: 2 }, 40), "warning");
  assert.equal(collectionLevel({ fresh: 40 }, 40), "ok");
  assert.equal(collectionLevel({ targets: 0, fresh: 0 }), "ok");
  assert.equal(collectionLevel({ targets: 10, fresh: 0 }), "warning");
});

test("review queue uses recent observations and rejects stale demand and invalid submissions", () => {
  const other = { id: "p13", slug: "dior-sauvage-edp-100ml" };
  const demand = { generatedAt: time, windowDays: 7, metric: "daily_tab_product_searches",
    products: [{ productSlug: product.slug, count: 9 }, { productSlug: other.slug, count: 2 }] };
  const queue = reviewQueue([product, other], demand, () => snapshot(), now);
  assert.equal(queue[0].product.id, other.id);
  assert.equal(queue[1].expires, now + RECENT_OBSERVATION_MS);
  assert.throws(() => reviewQueue([product], demand, () => snapshot(), now + RECENT_OBSERVATION_MS), /stale/);
  const row = { ...item, productId: product.id, store: "shilla", checkedAt: time, soldOut: false };
  validateReview(row, product, now);
  validateReview({ ...row, soldOut: true, priceKrw: null, priceUsd: null }, product, now);
  for (const fields of [{ soldOut: true }, { url: "https://example.org" }, { manufacturerRef: "other" },
    { priceBasis: "member" }, { checkedAt: at(1) }, { checkedAt: at(-RECENT_OBSERVATION_MS - 1) },
    { id: "shilla-1" }, { priceKrw: 0 }]) assert.throws(() => validateReview({ ...row, ...fields }, product, now));
});
