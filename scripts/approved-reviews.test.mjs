import test from "node:test";
import assert from "node:assert/strict";
import checks from "../data/official-store-checks.json" with { type: "json" };
import { loadSiteData } from "./snapshot-prices.mjs";
import { checkedLedger } from "../src/lib/review-policy.mjs";
import { preparePriceSnapshot } from "../src/lib/product-offer-validation.mjs";
import { soldOutChecks } from "../src/lib/store-checks.mjs";
import { selectPilotPrices } from "../src/lib/pilot-prices.mjs";
import { SHINSEGAE_REVIEW_ANR, SHINSEGAE_REVIEW_LIQUOR, shillaCollectionDetail } from "../src/lib/shinsegae-product-details.mjs";
import { createReader, revision, reviewHeaders } from "../netlify/functions/_shared/approved-reviews.mjs";

const { products } = loadSiteData();
const before = checks.slice(0, 41);
const sample = before.findLast(row => row.productId === "p15" && row.store === "shinsegae");
const time = Date.parse(sample.checkedAt) + 60000;
const stamp = offset => new Date(time + offset).toISOString();
const change = { ...sample, priceKrw: 176000, priceUsd: 132, checkedAt: stamp(0) };
const sold = { ...change, checkedAt: stamp(1000), soldOut: true };
for (const key of ["priceBasis", "priceKrw", "priceUsd"]) delete sold[key];
const accepted = [...before, change, sold];
const total = 72 * 3600000;
const product = products.find(p => p.id === "p15");
const empty = { productId: "p15", productSlug: product.slug, sources: {} };

test("only the original pre-registration archive is exempt from the current ledger schema", () => {
  const archive = checks.slice(0, 14);
  assert.equal(revision(archive), "14-a6487a70cd1b992d");
  assert.equal(checkedLedger(checks, archive, products), checks);
});

function memory() {
  let saved, writes = 0;
  return {
    async getWithMetadata() { return structuredClone(saved); },
    async setJSON(_key, data, mode) {
      assert.deepEqual(mode, saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
      saved = { data: structuredClone(data), etag: String(++writes) };
      return { modified: true };
    },
    count: () => writes
  };
}

test("an approval is an append-only history, not a replacement price", () => {
  assert.equal(checkedLedger(accepted, before, products, time + 1500), accepted);
  for (const bad of [before.slice(1), [change,...before], [...accepted, change], [...accepted, sold],
    [...before, change, { ...sold, priceKrw: 1 }], [...before, change, { ...sold, checkedAt: stamp(2000) }]]) {
    assert.throws(() => checkedLedger(bad, before, products, time + 1500));
  }
  for (const patch of [{ store:"hyundai" }, { id:"other" }, { manufacturerRef:"x" }, { title:"other" },
    { productId:"p17" }, { priceBasis:"member" }, { url:"https://example.org" }, { priceKrw:0 },
    { priceUsd: 3.555 }, { checkedAt: "2026-12-01" }, { checkedAt: "2026-12-31T25:00:00Z" },
    { extra:"irrelevant" }, { soldOut:true }]) {
    assert.throws(() => checkedLedger([...before,{ ...change,...patch }], before, products, time + 1500));
  }
});

test("the shared last good version survives a cold start, invalid batch, missing rows and network failure", async () => {
  const store = memory();
  let raw = [...before, change];
  const reader = () => createReader({ baseline: before, reuseMs: 0, download: async () => {
    if (!raw) throw new Error("offline");
    return raw;
  }});
  const one = reader();
  assert.equal((await one(products, store)).version, revision(raw));
  raw = accepted;
  const next = await reader()(products, store);
  assert.equal(next.fallback,false);
  assert.equal(store.count(),2);
  for (raw of [before, null, [...accepted, {...sold,priceKrw:1,checkedAt:stamp(2000)}]]) {
    for (const read of [one, reader()]) {
      const last = await read(products, store);
      assert.equal(last.fallback, true);
      assert.equal(last.version, next.version);
      assert.deepEqual(last.rows, accepted);
    }
  }
  assert.equal(store.count(),2);
});

test("a storage receipt requires a validated read of the same version, even on a cold start", async () => {
  const store = memory();
  const report = async (data, cache) => reviewHeaders(await createReader({
    baseline: before, download: async () => data
  })(products, cache))["X-Review-Stored-Version"];
  assert.equal(await report(before), undefined);
  assert.equal(await report(before, store), undefined);
  assert.equal(await report(before, store), revision(before));
  assert.equal(await report(accepted, store), undefined);
  assert.equal(await report(accepted, store), revision(accepted));
  assert.equal(await report(null, store), revision(accepted));
});

test("a warm reader adopts a newer shared version without re-downloading the whole file", async () => {
  const store = memory();
  let calls = 0;
  const board = createReader({ baseline: before, download: async () => { calls++; return [...before,change]; } });
  const detail = createReader({ baseline: before, download: async () => accepted });
  await board(products, store);
  await detail(products, store);
  assert.equal((await board(products,store)).version, revision(accepted));
  assert.equal(calls, 1);
  assert.equal(store.count(), 2);
});

test("concurrent reads share one download and a conflicting cache write cannot overwrite the winner", async () => {
  let calls = 0, reads = 0;
  const reader = createReader({ baseline: before, download: async () => { calls++; return [...before,change]; } });
  const store = { getWithMetadata: async () => ++reads === 1 ? null : {data:accepted,etag:"winner"},
    setJSON: async () => ({modified:false}) };
  const results = await Promise.all([reader(products,store), reader(products,store)]);
  assert.equal(calls,1);
  for (const result of results) assert.equal(result.version, revision(accepted));
});

test("fallback keeps the original timestamp and source; a sold-out notice cannot revive the earlier price", () => {
  const listed = preparePriceSnapshot(product,empty,time,[...before,change]).sources.shinsegae;
  assert.equal(listed.items[0].fetchedAt, change.checkedAt);
  assert.equal(listed.items[0].priceEvidenceUrl, change.url);
  assert.equal(listed.items[0].priceKrw, change.priceKrw);
  assert.equal(soldOutChecks("p15",time + total + 1000,accepted).length, 1);
  assert.equal(soldOutChecks("p15",time + total + 1001,accepted).length, 0);
  const after = preparePriceSnapshot(product,empty,time + total + 1001,accepted).sources.shinsegae;
  assert.equal(after.error, "stock_unverified");
  assert.deepEqual(after.items,[]);
  const later = {...listed,items:listed.items.map(item=>({...item, fetchedAt:stamp(2000)}))};
  assert.equal(preparePriceSnapshot(product,{...empty,sources:{shinsegae:later}},time+3000,accepted)
    .sources.shinsegae.items[0].fetchedAt, stamp(2000));
});

test("new search-list prices need exact approved evidence on both server and client", () => {
  const row = { ...before.findLast(r=>r.store==="shinsegae"&&r.productId==="p25"), checkedAt:stamp(0), priceKrw:161230 };
  const ledger = checkedLedger([...before,row],before,products,time);
  const offer = { ...row, storeId:row.store, observedAt:row.checkedAt, priceEvidenceUrl:row.url, krwPrice:row.priceKrw, usdPrice:row.priceUsd };
  delete offer.priceKrw;
  assert.equal(selectPilotPrices("p25",[offer],time,before).length,0);
  assert.equal(selectPilotPrices("p25",[offer],time,ledger).length,1);
  assert.equal(selectPilotPrices("p25",[{...offer,krwPrice:1}],time,ledger).length,0);
  assert.equal(selectPilotPrices("p25",[offer],time+total+1,ledger).length,0);
});

test("manual Shilla listings bind each regular bottle to its SKU, reference and evidence page", () => {
  for (const id of ["p12", "p17", "p25", "p26"]) {
    const row = checks.find(r => r.productId === id && r.store === "shilla" && r.checkedAt.startsWith("2027-01-02"));
    assert.ok(row);
    const now = Date.parse(row.checkedAt);
    assert.equal(shillaCollectionDetail(id), undefined);
    assert.doesNotThrow(() => checkedLedger([row], [], products, now));
    for (const patch of [{id: row.id + "9"}, {manufacturerRef: "other"}, {url: row.url + "?extra"},
      {title: row.title + " 한정판"}, {priceBasis: "member"}]) {
      assert.throws(() => checkedLedger([{...row,...patch}], [], products, now));
    }
  }
});

test("the alternate Shinsegae pages require a matching dated review and cannot supply an automatic quote", () => {
  for (const id of ["p17", "p25", "p26"]) {
    const url = id === "p17" ? SHINSEGAE_REVIEW_ANR : SHINSEGAE_REVIEW_LIQUOR;
    const row = checks.find(r => r.productId === id && r.store === "shinsegae" && r.url === url);
    assert.ok(row);
    const now = Date.parse(row.checkedAt);
    const reviews = checkedLedger([row], [], products, now);
    const offer = {id: row.id, title: row.title, brand: row.brand, storeId: row.store,
      manufacturerRef: row.manufacturerRef, observedAt: row.checkedAt, priceEvidenceUrl: row.url,
      krwPrice: row.priceKrw, usdPrice: row.priceUsd};
    assert.deepEqual(selectPilotPrices(id, [offer], now, []), []);
    assert.deepEqual(selectPilotPrices(id, [offer], now, reviews), [offer]);
    assert.deepEqual(selectPilotPrices(id, [{...offer, krwPrice: 1}], now, reviews), []);
    assert.deepEqual(selectPilotPrices(id, [offer], now + total + 1, reviews), []);
    for (const wrong of [url + "#other", id === "p17" ? SHINSEGAE_REVIEW_LIQUOR : SHINSEGAE_REVIEW_ANR]) {
      assert.throws(() => checkedLedger([{...row,url:wrong}], [], products, now));
    }
  }
});
