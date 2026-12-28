import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { loadSiteData } from "./snapshot-prices.mjs";
import { appendReviews, deskTargets, renderDesk, reviewBatch } from "./review-desk.mjs";
import { parsePriceLine } from "./review-desk/amount.mjs";
import { soldOutChecks } from "../src/lib/store-checks.mjs";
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
  const auto = { ...sold, fetchedAt: checkedAt, ...guest, priceEvidenceUrl: sold.url, soldOut: false };
  const snapshot = id => id === "p17" && ({ productId: id, productSlug: products.find(p => p.id === id).slug,
    sources: { shinsegae: { status: "ok", fetchedAt: checkedAt, items: [auto] } } });
  const updated = deskTargets(products, checks, snapshot, now);
  assert.throws(() => reviewBatch([{ ...sold, checkedAt: new Date(now - 50).toISOString() }], products, updated, now), /시각/);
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
