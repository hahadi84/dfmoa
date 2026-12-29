import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { load } from "cheerio";
import ts from "typescript";
import { purchaseExample, estimatePayment } from "../src/lib/deal-estimate.mjs";

function typedModule(name) {
  const source = readFileSync("src/lib/" + name + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  runInNewContext(outputText, { exports });
  return exports;
}

const { januaryGuide, januaryOffers } = typedModule("january-2027");
const { withMonthlyGuide, getLatestMonthlyDealReportForDate } = typedModule("monthly-deals");
const path = "/deals/2027-01";
const url = "https://www.dfmoa.com" + path;
const page = route => load(readFileSync("out" + route + "/index.html", "utf8"));

test("a January preview becomes current at midnight in Korea and survives collection once", () => {
  const dec = { slug: "2026-12", year: 2026, month: 12 };
  const reports = withMonthlyGuide([dec], januaryGuide);
  assert.equal(getLatestMonthlyDealReportForDate(reports, new Date("2026-12-31T14:59:59Z")), dec);
  assert.equal(getLatestMonthlyDealReportForDate(reports, new Date("2026-12-31T15:00:00Z")), januaryGuide);
  const issue = Object.freeze({
    ...januaryGuide, title: "정기 수집", publishedAt: "2027-01-01", updatedAt: "2027-01-04",
    benefits: [{ title: "1월 행사" }], coverage: [{ storeId: "lotte" }], sourceLinks: [{ url: "https://example.org" }],
  });
  const merged = withMonthlyGuide([issue, dec], januaryGuide);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].title, januaryGuide.title);
  assert.equal(merged[0].publishedAt, januaryGuide.publishedAt);
  assert.equal(merged[0].updatedAt, issue.updatedAt);
  for (const key of ["benefits", "sourceLinks", "coverage"]) assert.equal(merged[0][key], issue[key]);
  assert.equal(merged[1], dec);
});

test("only verified single benefits count, including the cent before each threshold", () => {
  const eligible = januaryOffers.filter(offer => offer.estimate);
  assert.equal(eligible.length, 3);
  for (const { estimate: { tiers } } of eligible) {
    let last = 0;
    for (const [minimum, credit] of tiers) {
      const below = purchaseExample((minimum - 0.01).toFixed(2), "1400");
      const at = purchaseExample(String(minimum), "1400");
      assert.equal(estimatePayment(below, tiers).credit, last);
      assert.deepEqual(estimatePayment(at, tiers), { credit, payment: minimum * 1400 - credit });
      last = credit;
    }
  }
  const quote = (id, usd) => estimatePayment(purchaseExample(usd, "1400"),
    januaryOffers.find(o => o.id === id).estimate.tiers);
  assert.equal(quote("shinsegae", "280").payment, 374000);
  assert.equal(quote("shinsegae", "280").payment - 5000, 369000);
  assert.equal(quote("shinsegae", "300").payment, 382000);
  assert.equal(quote("hyundai", "300").payment, 387000);
  assert.equal(quote("shilla-time", "300").payment, 410000);
  assert.equal(purchaseExample("99.99", "1400.50").krw, 140036);
  for (const invalid of ["", "-1", "0", "1e2", "99.999", "1,400", "Infinity", "12x"]) {
    assert.equal(purchaseExample(invalid, "1400"), null);
    assert.equal(purchaseExample("300", invalid), null);
  }
  assert.equal(estimatePayment(purchaseExample("100", "1"), [[100, 10000]]), null);
});

test("the exported guide exposes evidence, examples, canonical metadata, unique feed and sitemap URLs", () => {
  const $ = page(path);
  assert.equal($("h1").text(), januaryGuide.title);
  assert.equal($('link[rel="canonical"]').attr("href"), url);
  assert.equal($('meta[property="og:url"]').attr("content"), url);
  assert.doesNotMatch($('meta[name="robots"]').attr("content") || "", /noindex/);
  const article = $('script[type="application/ld+json"]').toArray().flatMap(e => JSON.parse($(e).html()))
    .find(item => item["@type"] === "Article" && item.mainEntityOfPage === url);
  assert.equal(article.headline, januaryGuide.title);
  assert.equal(article.datePublished, januaryGuide.publishedAt);
  const hosts = new Set();
  for (const offer of januaryOffers) {
    const section = $("#" + offer.id);
    hosts.add(new URL(offer.url).host);
    assert.equal(section.length, 1);
    assert.equal(section.find("a").attr("href"), offer.url);
    assert.ok(section.text().includes(offer.endDate));
    assert.ok(offer.startDate <= "2027-01-31" && offer.endDate >= "2027-01-01");
  }
  assert.equal(hosts.size, 4);
  assert.match($("#lotte").text(), /2026년 12월 31일/);
  assert.match($("#shilla-amex").text(), /49.50달러/);
  assert.equal(page("/deals")('main a[href="' + path + '"]').length, 1);
  for (const [file, tag] of [["sitemap", "loc"], ["feed", "guid"]]) {
    const xml = load(readFileSync("out/" + file + ".xml", "utf8"), { xml: true });
    assert.equal(xml(tag).filter((_, el) => xml(el).text() === url).length, 1);
  }
});
