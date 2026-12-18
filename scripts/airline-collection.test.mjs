import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as feed from "../src/lib/airline-event-feed.mjs";
import { audit, mergeCollection } from "./airline-collection.mjs";

const now = Date.parse("2026-12-18T21:15:00Z");
const item = {
  airline: "korean", id: "korean-example", type: "항공 운임", title: "테스트 쿠폰",
  target: "지정 노선", conditions: "공식 홈페이지 회원", period: ["2026-12-01", "2026-12-31"],
  travel: ["2027-01-01", "2027-03-01"], url: "https://www.koreanair.com/contents/promotion/list/2026/example",
};
const second = { ...item, id: "jeju-example", airline: "jeju", url: "https://www.jejuair.net/ko/event/eventDetail.do?eventNo=0000000001" };
const old = { updatedAt: "2026-12-17T21:00:00.000Z", events: [{ ...item, checked: "2026-12-18" }] };
const changes = { day: "2026-12-19", entries: [second], unchanged: [], closed: [] };

test("a partial review preserves missing issuers and their check dates, retries are idempotent", () => {
  const next = mergeCollection(old, changes, now);
  assert.deepEqual(next.events[0], old.events[0]);
  assert.equal(next.events[1].checked, changes.day);
  assert.equal(mergeCollection(next, changes, now + 1000), next);
  const report = audit(next, now);
  assert.equal(report.find(r => r.carrier === "korean").pending, 1);
  assert.equal(report.find(r => r.carrier === "jeju").confirmed, 1);
  const verified = mergeCollection(next, { ...changes, entries: [], unchanged: [item.id], closed: [second.id] }, now + 2000);
  assert.equal(verified.events.length, 1);
  assert.equal(verified.events[0].checked, changes.day);
  assert.equal(audit(verified, Date.parse("2026-12-25T15:00:00Z"))[0].visible, 0);
  const updated = mergeCollection(verified, { ...changes, entries: [{ ...item, title: "수정된 조건" }] }, now + 3000);
  assert.equal(updated.events.length, 1);
  assert.equal(updated.events[0].title, "수정된 조건");
});

test("invalid batches cannot overwrite a good snapshot or advance the observation date", () => {
  const before = JSON.stringify(old);
  for (const bad of [
    { entries: [] }, { closed: ["unknown"] }, { day: "2026-12-18" }, { unchanged: [second.id] },
    { entries: [second, second] }, { entries: [second, { ...second, id: "duplicate" }] },
    { unchanged: [item.id], closed: [item.id] },
    ...[
      { id: item.id }, { checked: changes.day }, { url: item.url },
      { url: "https://www.jejuair.net.evil.example/ko/event/eventDetail.do?eventNo=0000000001" },
      { url: second.url + "&next=other" }, { url: "javascript:void(0)" }, { title: "<img>" },
      { travel: ["2026-02-29","2026-04-29"] }, { period: ["2027-01-01","2026-12-31"] },
      { period: ["2026-12-01","2026-12-18"] }, { period: null }, { type: "unknown" }, { extra: true },
    ].map(fields => ({ entries: [{ ...second, ...fields }] })),
  ]) assert.throws(() => mergeCollection(old, { ...changes, ...bad }, now));
  assert.equal(JSON.stringify(old), before);
});

test("the airline endpoint only serves validated data from the fixed repository path", async () => {
  const source = readFileSync("netlify/functions/airline-events.mts", "utf8");
  const api = {};
  let response = Response.json({ updatedAt: "2026-01-01T00:00:00.000Z", events: [] });
  const requests = [];
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports: api, require: () => feed, AbortSignal, Response,
    fetch: async url => { requests.push(url); return response; },
  });
  assert.equal(api.config.path, "/api/airline-events");
  const url = "https://www.dfmoa.com/api/airline-events?source=untrusted";
  assert.equal((await api.default(new Request(url, { method: "POST" }))).status, 405);
  const result = await api.default(new Request(url));
  assert.equal(result.status, 200);
  assert.deepEqual(requests, ["https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/content/airline-events.json"]);
  for (response of [new Response(null, {status: 404}), Response.json({events: [{}]}), new Response("broken")]) {
    const bad = await api.default(new Request(url));
    assert.equal(bad.status, 503);
    assert.equal(bad.headers.get("cache-control"), "no-store");
  }
});
