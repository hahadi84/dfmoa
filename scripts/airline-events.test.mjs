import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { load } from "cheerio";
import ts from "typescript";
import * as feed from "../src/lib/airline-event-feed.mjs";

const events = {};
const initial = JSON.parse(fs.readFileSync("data/content/airline-events.json", "utf8"));
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/lib/airline-events.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: events, require: name => name.endsWith(".json") ? { default: initial } : feed });
const { airlines, airlineEvents, eventTypes, boundaries, listedEvents, periodText } = events;
const eventBoundaries = boundaries(airlineEvents);

test("promotions have distinct official notices, valid dates and refresh boundaries", () => {
  assert.equal(new Set(airlineEvents.map(e => e.id)).size, airlineEvents.length);
  assert.equal(new Set(airlineEvents.map(e => e.url)).size, airlineEvents.length);
  for (const e of airlineEvents) {
    assert.equal(new URL(e.url).protocol, "https:");
    assert.equal(new URL(e.url).origin, new URL(airlines[e.airline].url).origin);
    assert.ok(e.title && e.target && e.conditions && eventTypes.includes(e.type));
    for (const date of [e.checked, ...e.period, ...(e.travel || [])]) {
      assert.equal(new Date(date).toISOString().slice(0, 10), date);
    }
    assert.ok(e.period[0] <= e.period[1] && e.checked <= e.period[1]);
    if (e.travel) assert.ok(e.travel[0] <= e.travel[1]);
    for (const date of [e.checked, e.period[0]]) {
      assert.ok(eventBoundaries.includes(Date.parse(date + "T00:00:00+09:00")));
    }
    const end = feed.lastVisibleTime(e);
    assert.ok(eventBoundaries.includes(end));
    if (e.period[0] <= feed.koreanDay(end - 1)) assert.ok(listedEvents(end - 1).includes(e));
    assert.ok(!listedEvents(end).includes(e));
  }
});

test("visibility starts after both confirmation and opening, and ends at Korean midnight regardless of travel dates", () => {
  const sale = { checked: "2026-12-18", period: ["2026-12-10", "2026-12-20"], travel: ["2027-03-01", "2027-10-30"] };
  const later = { checked: "2026-12-17", period: ["2026-12-20", "2027-01-01"], travel: null };
  const list = [later, sale];
  const at = iso => listedEvents(Date.parse(iso), list);
  assert.equal(at("2026-12-17T14:59:59.999Z").length, 0);
  assert.deepEqual(at("2026-12-17T15:00:00Z"), [sale]);
  assert.deepEqual(at("2026-12-20T14:59:59.999Z"), [sale, later]);
  assert.deepEqual(at("2026-12-20T15:00:00Z"), [later]);
  assert.deepEqual(at("2026-12-23T14:59:59.999Z"), [later]);
  assert.deepEqual(at("2026-12-23T15:00:00Z"), []);
  assert.deepEqual(at("2027-03-01T00:00:00Z"), []);
  assert.deepEqual(list, [later, sale]);
  assert.equal(periodText(sale.period), "2026.12.10 ~ 12.20");
  assert.equal(periodText(later.period), "2026.12.20 ~ 2027.01.01");
});

test("the last good client view survives bad, stale or future network responses", () => {
  const base = { updatedAt: "2026-01-01T00:00:00.000Z", events: [] };
  const fresh = { ...base, updatedAt: "2026-01-02T00:00:00.000Z" };
  assert.equal(events.newerFeed(base, fresh), fresh);
  for (const bad of [null, {}, base, { ...fresh, events: [{}] }, { ...fresh, updatedAt: "2099-01-01T00:00:00.000Z" }]) {
    assert.equal(events.newerFeed(fresh, bad), fresh);
  }
});

test("static flight pages expose event navigation and official sites without advertising expired deals", () => {
  const read = path => load(fs.readFileSync("out" + path + "/index.html", "utf8"));
  const $ = read("/flight-deals");
  assert.equal($('main a[href="#airline-events"]').length, 1);
  assert.equal($("#airline-events h2").text(), "항공사 이벤트");
  assert.equal($("#airline-events article").length, 0);
  for (const { url } of Object.values(airlines)) {
    assert.equal($('#airline-events a[href="' + url + '"]').length, 1);
  }
  for (const page of ["/japan/flight-deals", "/benefits"]) {
    assert.equal(read(page)('main a[href="/flight-deals#airline-events"]').length, 1);
  }
});
