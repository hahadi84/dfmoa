import test from "node:test";
import assert from "node:assert/strict";
import { recoveryStores, scheduledShilla } from "./price-recovery.mjs";
import { createRetailerCollector } from "./retailer-snapshot.mjs";

const product = { id: "p25", slug: "ballantines-21-700ml", query: "발렌타인 21년 700ml" };
const fetchedAt = "2026-12-18T08:00:00+09:00";
const at = hours => Date.parse(fetchedAt) + hours * 3600000;
const attempt = (store, error) => ({ store, status: "error", queryAttempted: true, error, fetchedAt });
const input = (sources, p = product) => ({ productId: p.id, productSlug: p.slug, sources });

test("only known, recently failed routes are eligible for the evening collection", () => {
  const shilla = attempt("shilla", "HTTP 403");
  const shinsegae = attempt("shinsegae", "listing_not_featured");
  const snapshot = input({ shilla, shinsegae, lotte: attempt("lotte", "HTTP 403") });
  assert.deepEqual(recoveryStores(product, snapshot, at(11)), ["shilla", "shinsegae"]);
  for (const hours of [-1, 5, 20, 30]) assert.deepEqual(recoveryStores(product, snapshot, at(hours)), []);
  assert.deepEqual(recoveryStores({ ...product, slug: "other" }, snapshot, at(11)), []);
  assert.deepEqual(recoveryStores(product, input({ shilla: { ...shilla, queryAttempted: false } }), at(11)), []);
  const edt = { id: "p9", slug: "diptyque-do-son-75ml" };
  assert.deepEqual(recoveryStores(edt, input({ shilla }, edt), at(11)), []);
  for (const error of ["sold_out","product_match_failed","HTTP 429","cookie_or_login_required","robots_or_terms_restricted","stock_unverified"]) {
    assert.deepEqual(recoveryStores(product, input({ shilla: { ...shilla, error } }), at(11)), []);
  }
  const skipped = { ...shilla, fetchedAt: new Date(at(-24)).toISOString(), error: "search_paused",
    pausedAt: fetchedAt, queryAttempted: false };
  assert.deepEqual(recoveryStores(product, input({ shilla: skipped }), at(11)), ["shilla"]);
  const detail = { id: "p20", slug: "kiehls-ultra-facial-cream-125ml" };
  const failure = attempt("shinsegae", "request_failed_406");
  assert.deepEqual(recoveryStores(detail, input({ shinsegae: failure }, detail), at(11)), ["shinsegae"]);
  const search = { id: "p2", slug: "jo-malone-english-pear-100ml" };
  assert.deepEqual(recoveryStores(search, input({ shinsegae: failure }, search), at(11)), []);
});

test("three search denials pause the search, but a configured detail route remains independent", async () => {
  const calls = [];
  const run = scheduledShilla(async (query, { product }) => {
    calls.push(product.id);
    return attempt("shilla", "HTTP 403");
  });
  for (let i = 0; i < 3; i++) await run(product);
  const skipped = await run(product);
  assert.equal(skipped.queryAttempted, false);
  assert.equal(skipped.error, "search_paused");
  await run({ id: "p20", query: "키엘" });
  assert.deepEqual(calls, ["p25", "p25", "p25", "p20"]);
});

test("rate limits pause all routes and partial recovery never requests unrelated stores", async () => {
  const run = scheduledShilla(async () => attempt("shilla", "HTTP 429"));
  await run(product);
  assert.equal((await run({id:"p20"})).queryAttempted, false);
  let calls = 0;
  const other = createRetailerCollector(async () => { calls++; throw new Error("Unexpected request"); });
  assert.deepEqual(await other(product, ["shilla"]), []);
  assert.equal(calls, 0);
});
