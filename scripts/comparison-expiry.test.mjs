import assert from "node:assert/strict";
import test from "node:test";
import { comparisonWindow, eveningPlan, morningPlan } from "./price-priority.mjs";
import { recoveryStores } from "./price-recovery.mjs";
import { comparisonReview, reviewTarget, validateReview } from "./price-review.mjs";
import { deskTargets, renderDesk } from "./review-desk.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";

// Before the live ledger, so new reviews cannot move these fixed test deadlines.
const now = Date.parse("2025-12-18T19:00:00+09:00");
const hour = 3600000;
const at = hours => new Date(now + hours * hour).toISOString();
const bottle = { id: "p25", slug: "ballantines-21-700ml", query: "발렌타인 21년 700ml", volume: "700ml" };
const other = { id: "p26", slug: "johnnie-walker-blue-label-750ml", query: "조니워커 블루라벨 750ml" };
function source(store, age) {
  const shilla = store === "shilla";
  const item = { id: store + "-" + (shilla ? whiskyPilot.p25.shillaSku : whiskyPilot.p25.ssgCode),
    title: bottle.query, brand: "발렌타인", fetchedAt: at(-age), priceKrw: 150000, priceUsd: 110, priceBasis: "guest",
    priceEvidenceUrl: shilla ? whiskyPilot.p25.shillaUrl : SHINSEGAE_HOME };
  return { store, status: "ok", fetchedAt: item.fetchedAt, items: [item] };
}
function input(first, second) {
  return { productId: bottle.id, productSlug: bottle.slug, sources: {
    shilla: source("shilla", first), shinsegae: source("shinsegae", second),
  }};
}
function review(store, age) {
  const { id, title, url } = reviewTarget(bottle, store);
  return { productId: bottle.id, store, id, title, url, brand: "발렌타인", checkedAt: at(-age),
    priceBasis: "guest", priceKrw: 156000, priceUsd: 117, soldOut: false };
}

test("the Shilla Do Son EDP reference does not authorize the EDT, another SKU or a limited edition", () => {
  const edp = { id: "p116", brand: "Diptyque", volume: "75ml" };
  const row = { productId: edp.id, store: "shilla", title: "오 드 퍼퓸 도손 75ml", brand: "딥티크",
    url: "https://www.shilladfs.com/estore/kr/ko/p/5031434", manufacturerRef: "DOSONP75CV1", id: "shilla-064113000627",
    checkedAt: at(-1), priceBasis: "guest", priceKrw: 274968, priceUsd: 206, soldOut: false };
  validateReview(row, edp, now);
  for (const patch of [{ title: "오 드 뚜왈렛 도손 75ml" }, { id: "shilla-064113000599" },
    { title: "오 드 퍼퓸 리미티드 도손 75ml" }, { manufacturerRef: "DOSON100V2" }]) {
    assert.throws(() => validateReview({ ...row, ...patch }, edp, now));
  }
});

test("a comparison expires when the second newest shop exceeds 72h, not the first or last option", () => {
  const raw = input(60, 54);
  raw.sources.shilla.items.push(source("shilla", 70).items[0]);
  const prior = structuredClone(raw);
  const checks = [review("lotte", 48)];
  const window = comparisonWindow(bottle, raw, now, checks);
  assert.equal(window.stores.size, 3);
  assert.equal(window.comparisonUntil, now + 18 * hour);
  assert.equal(window.reason, "comparison_expiring");
  assert.equal(comparisonWindow(bottle, raw, now + 18 * hour, checks).stores.size, 2);
  const after = comparisonWindow(bottle, raw, now + 18 * hour + 1, checks);
  assert.equal(after.stores.size, 1);
  assert.equal(after.lostAt, window.comparisonUntil);
  assert.deepEqual(raw, prior);
  delete raw.sources.shinsegae;
  assert.equal(comparisonWindow(bottle, raw, now).comparisonUntil, null);
});

test("24h is inclusive for both the comparison gap and alert horizon, older prices stay historical", () => {
  assert.equal(comparisonWindow(bottle, input(48, 24), now).reason, "comparison_expiring");
  assert.equal(comparisonWindow(bottle, input(48, 24), now - 1).reason, null);
  const split = comparisonWindow(bottle, input(49, 1), now);
  assert.equal(split.stores.size, 1);
  assert.equal(split.reason, "comparison_split");
  assert.equal(split.pairUntil, now + 23 * hour);
  assert.equal(split.comparisonUntil, null);
  const lost = comparisonWindow(bottle, input(75, 74), now);
  assert.equal(lost.stores.size, 0);
  assert.equal(lost.reason, "comparison_expired");
  assert.equal(lost.lostAt, now - 3 * hour);
  assert.equal(comparisonWindow(bottle, input(145, 144), now).reason, null);
  const wrong = input(60, 52);
  wrong.sources.shinsegae.items[0].title = "발렌타인 21년 500ml";
  assert.equal(comparisonWindow(bottle, wrong, now).reason, null);
  assert.equal(comparisonWindow(bottle, input(61, -1), now).reason, null);
});

test("a comparison with no searches precedes single-price demand without adding evening retries", () => {
  const raw = input(60, 52);
  Object.assign(raw.sources.shilla, { status: "error", queryAttempted: true, error: "HTTP 403", lastCheckedAt: at(-7) });
  const read = id => id === bottle.id ? raw : null;
  const catalog = [other, bottle];
  const queue = [{ product: other, reason: "expiring", automated: true, count: 100, expires: now + hour }];
  const normal = eveningPlan(catalog, queue, read, now);
  assert.deepEqual(normal.targets, [bottle, other]);
  assert.deepEqual(eveningPlan(catalog, queue, read, now, true).targets, [other]);
  assert.equal(normal.comparisons.get(bottle.slug).comparisonUntil, now + 12 * hour);
  assert.deepEqual(recoveryStores(bottle, raw, now), ["shilla"]);
  assert.deepEqual(recoveryStores(bottle, raw, now + 13 * hour), []);
  const morning = morningPlan(catalog, queue, read, now);
  assert.deepEqual(morning.targets, [bottle, other]);
  raw.sources.shilla.error = "HTTP 429";
  assert.deepEqual(recoveryStores(bottle, raw, now), []);
  assert.equal(morningPlan(catalog, queue, read, now).comparisons.size, 0);
  raw.sources.shilla.error = "sold_out";
  assert.equal(comparisonWindow(bottle, raw, now).stores.size, 1);
});

test("review summary and offline desk cover lost pairs with no remaining prices and no demand", () => {
  const read = () => input(60, 52);
  const summary = comparisonReview([bottle], read, now);
  assert.match(summary, /복수 면세점 비교 1종 \/ 목표 10종/);
  assert.match(summary, /목표까지 9종.*갱신이 없으면 0종/);
  assert.match(summary, /2025-12-19 07:00 KST 비교 만료 예정.*두 곳 모두 재확인/);
  assert.match(summary, /ssgdfs\.com/);
  const later = now + 21 * hour;
  assert.match(comparisonReview([bottle], read, later), /비교 만료 · 현재 공개가 없음/);
  const checks = [review("shinsegae", 90), review("lotte", 100)];
  const tasks = deskTargets([bottle], checks, read, now);
  assert.equal(tasks[0].identity.store, "shinsegae");
  assert.equal(tasks[0].reason, "comparison_expiring");
  assert.equal(tasks[0].identity.priceKrw, undefined);
  assert.equal(deskTargets([bottle], checks, read, later)[0].reason, "comparison_expired");
  assert.match(renderDesk(tasks), /24시간 내 만료/);
});
