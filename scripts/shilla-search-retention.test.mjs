import assert from "node:assert/strict";
import test from "node:test";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { RECENT_OBSERVATION_MS } from "../src/lib/observation-policy.mjs";

const product = { id: "p25", slug: "ballantines-21-700ml", brand: "Ballantines", volume: "700ml" };
const fetchedAt = "2026-12-17T11:07:21+09:00";
const at = ms => new Date(Date.parse(fetchedAt) + ms).toISOString();
const item = {
  id: "shilla-046131000043", title: "발렌타인 21년 700ml", brand: "발렌타인",
  priceEvidenceUrl: "https://www.shilladfs.com/estore/kr/ko/b/ballantine",
  priceBasis: "guest", priceKrw: 147594, priceUsd: 110.5, fetchedAt,
};
function snapshot(fields) {
  return { productId: product.id, productSlug: product.slug, sources: { shilla: {
    store: "shilla", searchUrl: "https://www.shilladfs.com/estore/kr/ko/search?text=ballantines",
    queryAttempted: true, status: "ok", items: [item], fetchedAt, ...fields,
  } } };
}
const failure = overrides => snapshot({
  status: "error", error: "HTTP 403", fetchedAt: at(86400000), items: [], ...overrides,
});
const merge = (prev, next) => mergeSnapshotAfterFailure(prev, next, product);

test("paused searches do not advance observation or check times and never block expiry", () => {
  const attempt = failure({ error: "search_paused", queryAttempted: false });
  const retained = merge(snapshot(), attempt);
  assert.equal(retained.sources.shilla.lastCheckedAt, fetchedAt);
  assert.equal(retained.sources.shilla.pausedAt, at(86400000));
  assert.equal(retained.fetchedAt, fetchedAt);
  assert.equal(buildVerifiedHistoryRecord(product, attempt), null);
  const second = merge(retained, failure({ fetchedAt: at(2 * 86400000) }));
  assert.deepEqual(second.sources.shilla.items, [item]);
  const expired = merge(second, failure({ error: "search_paused", queryAttempted: false, fetchedAt: at(RECENT_OBSERVATION_MS + 1) }));
  assert.deepEqual(expired.sources.shilla.items, []);
});

test("recovery preserves an untouched second store without replaying it in history", () => {
  const previous = snapshot();
  const shinsegae = { store: "shinsegae", fetchedAt, status: "ok", items: [{ priceKrw: 100, fetchedAt }] };
  previous.sources.shinsegae = shinsegae;
  const current = snapshot({ items: [{ ...item, fetchedAt: at(90000000) }], fetchedAt: at(90000000) });
  const merged = merge(previous, current);
  assert.deepEqual(merged.sources.shinsegae, shinsegae);
  assert.equal(merged.fetchedAt, at(90000000));
  assert.equal(buildVerifiedHistoryRecord(product, current).observations.shinsegae, undefined);
  assert.equal(merge({ ...previous, productSlug: "other" }, current).sources.shinsegae, undefined);
});

test("a denied Shilla search preserves only the original observation and never extends its 72 hour window", () => {
  const attempt = failure();
  const first = merge(snapshot(), attempt);
  assert.equal(first.fetchedAt, fetchedAt);
  assert.deepEqual(first.sources.shilla, {
    ...attempt.sources.shilla, items: [item], lastCheckedAt: at(86400000), fetchedAt,
  });
  assert.equal(buildVerifiedHistoryRecord(product, attempt), null);
  const second = merge(first, failure({ fetchedAt: at(RECENT_OBSERVATION_MS) }));
  assert.deepEqual(second.sources.shilla.items, [item]);
  assert.equal(second.sources.shilla.lastCheckedAt, at(RECENT_OBSERVATION_MS));
  const expired = merge(second, failure({ fetchedAt: at(RECENT_OBSERVATION_MS + 1) }));
  assert.equal(expired.fetchedAt, null);
  assert.deepEqual(expired.sources.shilla.items, []);
});

test("temporary failures followed by a pause keep only the same verified guest observation", () => {
  for (const error of ["HTTP 406", "HTTP 429", "HTTP 503", "network_error", "fetch failed",
    "타임아웃", "The operation was aborted due to timeout"]) {
    const attempt = failure({ error });
    const first = merge(snapshot(), attempt);
    assert.equal(first.fetchedAt, fetchedAt);
    assert.equal(buildVerifiedHistoryRecord(product, attempt), null);
    const pause = ms => failure({ error: "search_paused", queryAttempted: false, fetchedAt: at(ms) });
    const retained = merge(first, pause(RECENT_OBSERVATION_MS));
    assert.deepEqual(retained.sources.shilla.items, [item]);
    assert.equal(retained.sources.shilla.lastCheckedAt, at(86400000));
    assert.equal(retained.fetchedAt, fetchedAt);
    assert.deepEqual(merge(retained, pause(RECENT_OBSERVATION_MS + 1)).sources.shilla.items, []);
    assert.deepEqual(merge(snapshot({ searchUrl: "https://example.org/" }), attempt).sources.shilla.items, []);
    assert.deepEqual(merge(snapshot(), failure({ error, queryAttempted: false })).sources.shilla.items, []);
    assert.deepEqual(mergeSnapshotAfterFailure(snapshot(), attempt).sources.shilla.items, []);
  }
});

test("the denied search must match a verified public price for this exact product and source", () => {
  const previous = snapshot();
  for (const prior of [
    { ...previous, productId: "p29" }, { ...previous, productSlug: "other" },
    snapshot({store:"lotte"}), snapshot({status:"disabled_by_policy"}),
    snapshot({status:"error",error:"sold_out"}), snapshot({searchUrl:"https://example.org/"}),
  ]) assert.deepEqual(merge(prior, failure()).sources.shilla.items, []);
  for (const fields of [
    { title: "발렌타인 21년 500ml" }, { id: "shilla-1234" }, { priceEvidenceUrl: "" },
    { priceKrw: 0 }, { priceBasis: "member" }, { fetchedAt: null }, { fetchedAt: at(86400001) },
  ]) {
    const prior = snapshot({ items: [{ ...item, ...fields }] });
    assert.deepEqual(merge(prior, failure()).sources.shilla.items, []);
  }
  assert.deepEqual(mergeSnapshotAfterFailure(previous, failure()).sources.shilla.items, []);
});

test("stock notices, blocked policies, mismatches and successful checks supersede older prices", () => {
  const retained = merge(snapshot(), failure());
  for (const fields of [
    {error:"sold_out"}, {error:"stock_unverified"}, {error:"product_match_failed"},
    {error:"robots_or_terms_restricted"}, {error:"cookie_or_login_required"}, {error:"HTTP 401"},
    {error:"search_paused",queryAttempted:true},
    {status:"disabled_by_policy"}, {queryAttempted:false}, {searchUrl:"https://example.org/"},
    {status:"ok", error:null}, {fetchedAt:"invalid"},
  ]) {
    const cleared = merge(retained, failure(fields));
    assert.deepEqual(cleared.sources.shilla.items, []);
    assert.deepEqual(merge(cleared, failure()).sources.shilla.items, []);
  }
  const fresh = snapshot({fetchedAt:at(90000000),items:[{...item,priceKrw:150000,fetchedAt:at(90000000)}]});
  assert.deepEqual(merge(retained, fresh).sources.shilla, fresh.sources.shilla);
});
