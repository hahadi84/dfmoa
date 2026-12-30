import test from "node:test";
import assert from "node:assert/strict";
import { recoveryStores, scheduledShilla } from "./price-recovery.mjs";
import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { demandQueue, prioritizedDemand, morningPlan, morningTargets, eveningTargets } from "./price-priority.mjs";
import { buildVerifiedHistoryRecord } from "./verified-price-history.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";

const product = { id: "p25", slug: "ballantines-21-700ml", query: "발렌타인 21년 700ml" };
// Keep the fixture independent of later official reviews of these bottles.
const fetchedAt = "2025-12-18T08:00:00+09:00";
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

const bottle = { ...product, volume: "700ml", brand: "Ballantines" };
const demand = (rows = [bottle]) => ({ generatedAt: fetchedAt, windowDays: 7, metric: "daily_tab_product_searches",
  products: rows.map((p, i) => ({ productSlug: p.slug, count: i + 1 })) });
function observed(hours, store = "shilla") {
  const stamp = new Date(at(-hours)).toISOString();
  const shilla = store === "shilla";
  const item = { id: store + "-" + (shilla ? whiskyPilot.p25.shillaSku : whiskyPilot.p25.ssgCode),
    title: bottle.query, brand: "발렌타인", fetchedAt: stamp, priceKrw: 150000, priceBasis: "guest",
    priceEvidenceUrl: shilla ? whiskyPilot.p25.shillaUrl : SHINSEGAE_HOME };
  return { store, status: "ok", fetchedAt: stamp, items: [item] };
}
const classify = (sources, history = []) => demandQueue([bottle], demand(), () => input(sources), at(0), () => history)[0];

test("priority follows the final verified observation including exact 24h and 72h boundaries", () => {
  const due = { ...observed(48), lastCheckedAt: fetchedAt, pausedAt: fetchedAt };
  const row = classify({ shilla: due });
  assert.equal(row.reason, "expiring");
  assert.equal(row.expires, at(24));
  assert.equal(classify({ shilla: observed(72) }).reason, "expiring");
  const expired = classify({ shilla: observed(73) });
  assert.equal(expired.reason, "expired");
  assert.equal(expired.latest, undefined);
  assert.equal(expired.expires, 0);
  assert.equal(classify({ shilla: observed(145) }).reason, "missing");
  assert.equal(classify({ shilla: observed(-1) }).reason, "missing");
  assert.equal(classify({ shilla: due, shinsegae: observed(1, "shinsegae") }).reason, "current");
  const failed = { ...due, status: "error", error: "HTTP 403", fetchedAt };
  assert.equal(classify({ shilla: failed }).expires, at(24));
  const undated = { ...failed, items: [{ ...failed.items[0], fetchedAt: undefined }] };
  assert.equal(classify({ shilla: undated }).reason, "missing");
  assert.equal(classify({ shilla: { ...failed, error: "sold_out" } }).reason, "missing");
  const wrong = observed(60);
  wrong.items[0].title = "발렌타인 21년 500ml";
  assert.equal(classify({ shilla: wrong }).reason, "missing");
});

test("morning refresh uses the final verified expiry within 36h even without search demand", () => {
  const due = (sources, raw = input(sources)) => morningPlan([bottle], [], () => raw, at(0)).due.get(bottle.slug);
  assert.equal(due({ shilla: observed(36) }), at(36));
  assert.equal(due({ shilla: observed(72) }), at(0));
  for (const hours of [35, 73, -1]) assert.equal(due({ shilla: observed(hours) }), undefined);
  assert.equal(due({ shilla: observed(60), shinsegae: observed(10, "shinsegae") }), undefined);
  const source = observed(50);
  assert.equal(due({ shilla: { ...source, status: "error", error: "HTTP 403", lastCheckedAt: fetchedAt } }), at(22));
  for (const error of ["sold_out", "stock_unverified", "cookie_or_login_required", "robots_or_terms_restricted"]) {
    assert.equal(due({ shilla: { ...source, status: "error", error, lastCheckedAt: fetchedAt } }), undefined);
  }
  assert.equal(due({}, { ...input({ shilla: source }), productSlug: "other" }), undefined);
  source.items[0].observationMethod = "manual";
  assert.equal(due({ shilla: source }), undefined);
});

test("36h morning planning does not change 24h review labels or enable an evening retry", () => {
  const other = { id: "p26", slug: "johnnie-walker-blue-label-750ml" };
  const products = [bottle, other];
  const read = id => id === bottle.id ? input({ shilla: observed(44) }) : null;
  const queue = demandQueue(products, demand(products), read, at(0));
  const plan = morningPlan(products, queue, read, at(0));
  assert.deepEqual(plan.priority.map(row => row.reason), ["current", "missing"]);
  assert.deepEqual(prioritizedDemand(queue).map(row => row.reason), ["missing", "current"]);
  assert.deepEqual(eveningTargets(products, plan.priority, true), []);
  assert.equal(new Set(plan.targets).size, plan.targets.length);
});

test("verified history can prioritize a dropped record without supplying a price or reviving sold-out stock", () => {
  const history = buildVerifiedHistoryRecord(bottle, input({ shilla: observed(80) }));
  const paused = { ...attempt("shilla", "search_paused"), queryAttempted: false, items: [] };
  const row = classify({ shilla: paused }, [history]);
  assert.equal(row.reason, "expired");
  assert.equal(row.latest, undefined);
  assert.equal(classify({ shilla: { ...paused, error: "sold_out" } }, [history]).reason, "missing");
  for (const record of [{ ...history, productId: "p26" }, { ...history, validationVersion: "old" },
    { ...history, observations: { shilla: { ...history.observations.shilla, priceBasis: "member" } } }]) {
    assert.equal(classify({ shilla: paused }, [record]).reason, "missing");
  }
});

test("priority changes only order, keeps fixed comparisons unique and never broadens a targeted recovery", () => {
  const other = { id: "p26", slug: "johnnie-walker-blue-label-750ml" };
  const detail = { id: "p117", slug: "diptyque-do-son-edt-50ml" };
  const unverified = { id: "p9", slug: "diptyque-do-son-75ml" };
  const catalog = [unverified, other, detail, bottle];
  const requested = [bottle, other, detail, unverified];
  const queue = demandQueue(catalog, demand(requested), id =>
    id === bottle.id ? input({ shilla: observed(60) }) : null, at(0));
  const priority = prioritizedDemand(queue);
  assert.deepEqual(priority.map(row => row.product.id), ["p25", "p117", "p26"]);
  assert.equal(prioritizedDemand(queue, { includeManual: true }).length, 4);
  assert.deepEqual(morningTargets(catalog, priority), [bottle, other, detail]);
  assert.deepEqual(eveningTargets(catalog, priority), [bottle, detail, other, unverified]);
  assert.deepEqual(eveningTargets(catalog, priority, true), [bottle]);
  assert.deepEqual(eveningTargets(catalog, [], true), []);
  assert.deepEqual(eveningTargets(catalog, []), catalog);
  assert.throws(() => demandQueue(catalog, demand(requested), () => null, at(49)), /stale/);
});
