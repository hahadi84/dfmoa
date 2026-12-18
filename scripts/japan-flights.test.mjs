import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { load } from "cheerio";
import { isAdContentPath } from "../src/lib/adsense-policy.mjs";

const flight = {};
const source = fs.readFileSync("src/lib/japan-flights.ts", "utf8");
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: flight });
const { applyFare, emptyTicket, compareTickets, hasPublishedFare, totals, parseWon, FLIGHTS_PATH } = flight;

test("promotional amounts follow the Korea sales cutoff, not last boarding or build time", () => {
  assert.equal(hasPublishedFare("KIX", Date.parse("2026-12-17T14:59:59Z")), false);
  assert.equal(hasPublishedFare("KIX", Date.parse("2027-01-26T14:59:59Z")), true);
  assert.equal(hasPublishedFare("KIX", Date.parse("2027-01-26T15:00:00Z")), false);
  assert.equal(hasPublishedFare("NRT", Date.parse("2027-01-26T15:00:00Z")), true);
  assert.equal(hasPublishedFare("NRT", Date.parse("2027-03-27T15:00:00Z")), false);
});

test("a missing return ticket or missing selected baggage fee never counts as zero", () => {
  const tokyo = applyFare(emptyTicket(), "NRT");
  assert.equal(tokyo.mode, "split");
  assert.equal(totals(tokyo, "none").total, null);
  tokyo.back = "105,200";
  assert.equal(totals(tokyo, "none").total, 196000);
  assert.equal(totals(tokyo, "return").total, null);
  tokyo.backFee = "0";
  assert.equal(totals(tokyo, "return").total, 196000);
  assert.equal(totals(tokyo, "both").total, null);
  tokyo.outFee = "20000";
  assert.equal(totals(tokyo, "both").total, 216000);
  assert.equal(totals(tokyo, "out").total, 216000);
  const osaka = applyFare(emptyTicket(), "KIX");
  assert.equal(totals(osaka, "none").total, 161500);
  assert.equal(totals(osaka, "return").total, null);
});

test("selection changes which fare wins and a tie has no winner", () => {
  const a = { ...emptyTicket(), round: "168,000원", backFee: "４００００" };
  const b = { ...emptyTicket(), round: "192000", backFee: "0" };
  const compare = bags => compareTickets(totals(a, bags), totals(b, bags));
  assert.match(compare("none"), /A가 24,000원/);
  assert.match(compare("return"), /B가 16,000원/);
  a.backFee = "24000";
  assert.match(compare("return"), /같습니다/);
  a.backFee = "";
  assert.doesNotMatch(compare("return"), /더 저렴합니다/);
});

test("reject invalid and partial currency input", () => {
  for (const value of ["", "-1", "+120", "0.4", "100,00", "1e4", "500엔", "1+2", "100000000"]) {
    assert.equal(parseWon(value, true), null);
  }
  assert.equal(parseWon("0"), null);
  assert.equal(parseWon("0", true), 0);
  assert.equal(parseWon("12,000 원"), 12000);
});

test("static page stays accessible without ads or stale promotional markup", () => {
  const readPage = path => load(fs.readFileSync("out" + path + "/index.html", "utf8"));
  const $ = readPage(FLIGHTS_PATH);
  assert.equal(isAdContentPath(FLIGHTS_PATH), false);
  assert.equal($('link[rel="canonical"]').attr("href"), "https://www.dfmoa.com" + FLIGHTS_PATH);
  assert.match($("h1").text(), /인천 출발 일본 항공권/);
  assert.doesNotMatch($("main").clone().find("script").remove().end().text(), /161,500|90,800/);
  for (const path of ["/japan", "/airport"]) {
    assert.equal(readPage(path)('a[href="' + FLIGHTS_PATH + '"]').length, 1);
  }
  const links = $('main a[href^="/product/"],main a[href^="/airport/icn-"]');
  assert.equal(links.length, 8);
  links.each((_, a) => assert.ok(readPage($(a).attr("href"))("h1").length));
});

test("Korean home exposes the flight category and links every listed airport to its calculator", () => {
  const home = load(fs.readFileSync("out/index.html", "utf8"));
  assert.equal(home('.topnav > a[href="/flight-deals"]').text().trim(), "항공권 특가");
  assert.equal(home('main .home-flights[href="/flight-deals"]').length, 1);
  assert.equal(home('.home-shortcuts a[href="/flight-deals"]').length, 0);
  const board = load(fs.readFileSync("out/flight-deals/index.html", "utf8"));
  assert.equal(board('link[rel="canonical"]').attr("href"), "https://www.dfmoa.com/flight-deals");
  assert.equal(isAdContentPath("/flight-deals"), false);
  assert.doesNotMatch(board("main").clone().find("script").remove().end().text(), /161,500|90,800/);
  for (const code of flight.destinations) {
    const row = board(`main a[href="${FLIGHTS_PATH}?route=${code}#flight-cost"]`);
    assert.equal(row.length, 1);
    assert.ok(row.text().includes(flight.routes[code].city));
  }
  assert.ok(fs.readFileSync("out/sitemap.xml", "utf8").includes("<loc>https://www.dfmoa.com/flight-deals</loc>"));
});
