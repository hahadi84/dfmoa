import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluatePilotCheck, reportPilotComparison, snapshotEvidence } from "./pilot-comparison.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";

const catalog = new Map(Object.entries(whiskyPilot).map(([id, b]) =>
  [id, { id, slug:id, name:b.title, brand:b.brand, volume:id === "p25" ? "700ml" : "750ml" }]));
function snapshots(stamp) {
  return new Map([...catalog].map(([id, product]) => {
    const b = whiskyPilot[id];
    const sources = {};
    for (const store of ["shilla", "shinsegae"]) {
      const shilla = store === "shilla";
      sources[store] = { status:"ok", items:[{
        id:store + "-" + (shilla ? b.shillaSku : b.ssgCode), priceBasis:"guest", brand:product.brand,
        title:shilla ? b.shillaTitle : b.title, fetchedAt:stamp, priceKrw:130000, priceUsd:100,
        priceEvidenceUrl:shilla ? b.shillaUrl : SHINSEGAE_HOME,
      }] };
    }
    return [id, {productId:id, productSlug:id, sources}];
  }));
}

test("only different Korean dates with a new observation for each product count", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dfmoa-whisky-"));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  const first = "2026-12-04T23:50:00+09:00", second = "2026-12-05T00:10:00+09:00";
  const saved = snapshots(first);
  const report = (stamp, record = true) => reportPilotComparison(catalog, saved, dir, record, Date.parse(stamp));
  assert.deepEqual(report(first, false).days, []);
  assert.deepEqual(report(first).days, ["2026-12-04"]);
  assert.deepEqual(report(first).days, ["2026-12-04"]);
  assert.equal(report(second).current.qualifies, false);
  saved.get("p25").sources.shilla.items[0].fetchedAt = second;
  assert.equal(report(second).current.qualifies, false);
  saved.get("p26").sources.shilla.items[0].fetchedAt = second;
  assert.deepEqual(report(second).days, ["2026-12-04", "2026-12-05"]);
  saved.get("p25").sources.shinsegae.items[0].title += " 에디션";
  const reduced = report(second);
  assert.equal(reduced.current.products[0].offers.length, 1);
  assert.deepEqual(reduced.days, ["2026-12-04", "2026-12-05"]);
});

test("older, unverified and future observations and duplicate stores cannot qualify", () => {
  const now = "2026-12-04T10:00:00+09:00", saved = snapshots(now);
  const sample = { checkedAt:now, products:{} };
  for (const [id, p] of catalog) sample.products[id] = snapshotEvidence(p, saved.get(id));
  const pass = value => evaluatePilotCheck(catalog, value, Date.parse(now)).qualifies;
  assert.ok(pass(sample));
  for (const patch of [{observedAt:"2026-12-03T09:59:59+09:00"}, {observedAt:"2026-12-01T09:59:59+09:00"},
    {observedAt:"2026-12-05T10:00:00+09:00"}, {priceEvidenceUrl:""}, {storeId:"shilla"}, {usdPrice:0}]) {
    const invalid = structuredClone(sample);
    Object.assign(invalid.products.p25[1], patch);
    assert.equal(pass(invalid), false);
  }
  assert.equal(pass({...sample, checkedAt:"2026-12-05T10:00:00+09:00"}), false);
});
