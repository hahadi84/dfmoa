import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { loadSiteData } from "./snapshot-prices.mjs";
import { appendReviews, deskTargets, renderDesk, reviewBatch } from "./review-desk.mjs";
import { parsePriceLine, parseShinsegaeSelection } from "./review-desk/amount.mjs";
import { soldOutChecks } from "../src/lib/store-checks.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import checks from "../data/official-store-checks.json" with { type: "json" };

const { products } = loadSiteData();
const now = Math.max(...checks.map(row => Date.parse(row.checkedAt))) + 3600000;
const checkedAt = new Date(now).toISOString();
const targets = deskTargets(products, checks, () => null, now);
const guest = { priceBasis: "guest", priceUsd: 120.5, priceKrw: 160900 };
const price = { ...targets.find(t => t.identity.store === "lotte" && t.identity.productId === "p25").identity,
  soldOut: false, ...guest, checkedAt };
const sold = { ...targets.find(t => t.identity.store === "shinsegae" && t.identity.productId === "p17").identity,
  soldOut: true, checkedAt };
const check = rows => reviewBatch(rows, products, targets, now);

test("only a single complete visible currency pair can populate the review form", () => {
  for (const line of ["판매가 $120.50 (160,900원)", "$120.5\n160900원", "USD 120.50 / ₩160,900", "US$120.50 · 160,900원"]) {
    assert.deepEqual(parsePriceLine(line), guest);
  }
  for (const line of ["", "로그인 후 할인율 확인 $120.50 160900원", "회원가 $120.50 160900원", "$120.50 160,900원 쿠폰가",
    "$120.50원", "$123456원", "$120.5", "$120 160,900", "$120.50 16,0900원", "$120.501 100원",
    "$0 1원", "$5 0원", "$5 (100원", "$100 $120.50 160900원", "$120.50 160900원 100원"]) {
    assert.equal(parsePriceLine(line), undefined, line);
  }
});

test("Shinsegae pasted details require the exact registered variant, available stock and one selling price", () => {
  const id = productId => targets.find(t => t.identity.store === "shinsegae" && t.identity.productId === productId).identity;
  const sample = [
    "딥티크 DIPTYQUE", "오 드 퍼퓸 도손 75ml", "판매가", "$206", "275,360원",
    "할인가", "로그인 후 최대혜택 할인가를 확인하세요.", "바로구매",
    "Ref.NO", "DOSONP75CV1", "상품 코드", "103988000079",
  ].join("\n");
  const parse = text => parseShinsegaeSelection(text, id("p116"));
  assert.deepEqual(parse(sample), { priceBasis: "guest", priceUsd: 206, priceKrw: 275360 });
  assert.deepEqual(parse(sample.replaceAll("\n", "\t")), parse(sample));
  assert.deepEqual(parseShinsegaeSelection("키엘 KIEHL'S\n울트라 훼이셜 크림 125ml\n판매가 $60 80,202원\n바로 구매\nRef.NO S0666100 상품 코드 104050100240", id("p20")),
    { priceBasis: "guest", priceUsd: 60, priceKrw: 80202 });
  for (const [from, to] of [["딥티크", "키엘"], ["75ml", "75ml 리필"], ["75ml", "50ml"], ["퍼퓸", "뚜왈렛"],
    ["판매가", "회원판매가"], ["판매가", "쿠폰 적용\n판매가"], ["판매가", "할인가"], ["바로구매", ""],
    ["275,360원", "275,360원\n회원 전용"], ["바로구매", "바로구매\n판매 중단"],
    ["바로구매", "바로구매\n일시 품절"], ["바로구매", "바로구매\n재입고 알림"], ["바로구매", "바로구매\n구매 불가"],
    ["275,360원", "275,360원\n$100 130,000원"], ["275,360원", ""], ["DOSONP75CV1", "DOSON50V2"],
    ["103988000079", "1039880000791"], ["상품 코드", "상품 코드 001\n상품 코드"]]) {
    assert.equal(parse(sample.replace(from, to)), undefined, to);
  }
  for (const productId of ["p117", "p118", "p25"]) assert.equal(parseShinsegaeSelection(sample, id(productId)), undefined);
  assert.equal(parse(sample + "\n" + sample), undefined);
  assert.equal(parseShinsegaeSelection(sample, { ...id("p116"), store: "lotte" }), undefined);
});

test("the offline queue covers the approved targets only and keeps previous prices out of new records", () => {
  assert.equal(new Set(targets.map(t => t.identity.productId)).size, 11);
  assert.equal(targets.filter(t => t.identity.store === "lotte").length, 6);
  assert.equal(targets.filter(t => t.identity.store === "shinsegae").length, 10);
  for (const { identity } of targets) {
    assert.equal(identity.checkedAt, undefined);
    assert.equal(identity.priceKrw, undefined);
    assert.equal(identity.soldOut, undefined);
    check([{ ...identity, checkedAt, soldOut: true }]);
    check([{ ...identity, checkedAt, soldOut: false, ...guest }]);
  }
  const html = renderDesk([{ ...targets[0], query: "</script><img src=x>" }]);
  assert.ok(!html.includes("</script><img"));
  assert.ok(!/<(?:script|link|img)[^>]+(?:src|href)=/i.test(html));
});

test("reject changed listing, conditional, duplicate, invalid or older reviews as a batch", () => {
  assert.deepEqual(check([price, sold]), [price, sold]);
  for (const patch of [{ title: "wrong" }, { brand: "other" }, { manufacturerRef: "zzz" }, { priceBasis: "member" },
    { url: price.url + "#x" }, { priceKrw: 0 }, { priceUsd: 120.012 }, { soldOut: true }, { checkedAt: "not-a-date" },
    { checkedAt: new Date(now + 1).toISOString() }, { checkedAt: new Date(now - 73 * 3600000).toISOString() },
    { checkedAt: new Date(targets.find(t => t.identity.id === price.id).prior.checkedAt).toISOString() }]) {
    assert.throws(() => check([sold, { ...price, ...patch }]));
  }
  assert.throws(() => check([{ ...sold, manufacturerRef: "PLW501" }]));
  assert.throws(() => check([price, price]));
  assert.throws(() => check([]));
});

test("newer automated observations take precedence over a delayed manual import", () => {
  // The scheduled detail URL can differ from the last manually reviewed page.
  const url = shinsegaeDetail("p17").url;
  const auto = { ...sold, url, fetchedAt: checkedAt, ...guest, priceEvidenceUrl: url, soldOut: false };
  const snapshot = id => id === "p17" && ({ productId: id, productSlug: products.find(p => p.id === id).slug,
    sources: { shinsegae: { status: "ok", fetchedAt: checkedAt, items: [auto] } } });
  const updated = deskTargets(products, checks, snapshot, now);
  assert.equal(updated.find(t => t.identity.id === auto.id).prior.checkedAt, checkedAt);
  assert.throws(() => reviewBatch([{ ...sold, checkedAt: new Date(now - 50).toISOString() }], products, updated, now), /시각/);
});

test("a detail 406 needs follow-up only until a newer review, never for a skipped attempt", () => {
  const task = targets.find(t => t.identity.productId === "p20" && t.identity.store === "shinsegae");
  const product = products.find(p => p.id === task.identity.productId);
  const source = { store: "shinsegae", searchUrl: task.identity.url, status: "error", httpStatus: 406, items: [],
    error: "request_failed_406", queryAttempted: true, fetchedAt: task.prior.checkedAt, lastCheckedAt: checkedAt };
  const get = patch => deskTargets([product], checks, () => ({ productId: product.id, productSlug: product.slug,
    sources: { shinsegae: { ...source, ...patch } } }), now)[0];
  assert.equal(get({}).needsReview, true);
  assert.equal(get({ lastCheckedAt: task.prior.checkedAt }).needsReview, false);
  assert.equal(get({ queryAttempted: false }).needsReview, false);
  assert.equal(get({ searchUrl: "https://www.ssgdfs.com/" }).needsReview, false);
  assert.equal(get({ error: "request_failed_429" }).needsReview, false);
});

test("an explicit append preserves prior rows, rejects re-imports and detects intervening edits", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dfmoa-review-"));
  const dest = path.join(dir, "check.json");
  t.after(() => { fs.unlinkSync(dest); fs.rmdirSync(dir); });
  const original = JSON.stringify(checks);
  fs.writeFileSync(dest, original);
  appendReviews(dest, original, check([price, sold]));
  const updated = JSON.parse(fs.readFileSync(dest, "utf8"));
  assert.deepEqual(updated, [...checks, price, sold]);
  assert.throws(() => reviewBatch([price], products, deskTargets(products, updated, () => null, now), now));
  assert.throws(() => appendReviews(dest, original, [price]), /변경/);
  assert.deepEqual(JSON.parse(fs.readFileSync(dest, "utf8")), updated);
});

test("a newer restock clears a previous sold-out notice for that shop only", () => {
  const again = { ...sold, soldOut: false, ...guest, checkedAt: new Date(now + 1000).toISOString() };
  const other = { ...sold, store: "lotte" };
  assert.deepEqual(soldOutChecks("p17", now + 1000, [again, sold, other]), [other]);
});
