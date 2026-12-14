import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { load } from "cheerio";
import ts from "typescript";

const origin = "https://www.dfmoa.com";
const edt = "/product/diptyque-do-son-75ml";
const edp = "/product/diptyque-do-son-edp-75ml";
const page = path => load(readFileSync("out" + path + "/index.html", "utf8"));

test("beauty pages keep exact specifications, time labels and metadata consistent in exported HTML", () => {
  for (const [slug, ref, label] of [
    ["estee-lauder-anr-100ml", "PG5401", "100ml"],
    ["kiehls-ultra-facial-cream-125ml", "S0666100", "리필"],
  ]) {
    const $ = page("/product/" + slug);
    const nodes = $('script[type="application/ld+json"]').toArray().flatMap(el => JSON.parse($(el).text()));
    const web = nodes.find(node => node["@type"] === "WebPage");
    assert.equal(web.description, $('meta[name="description"]').attr("content"));
    assert.equal(web.url, origin + "/product/" + slug);
    assert.equal(nodes.some(node => node["@type"] === "Product"), false);
    $("script, template, [hidden]").remove();
    assert.ok($("main").text().includes(web.description));
    assert.ok(web.description.includes(ref));
    assert.ok($("title").text().includes(label));
    assert.doesNotMatch($("#public-prices").text(), /0개 가격|가격 확인 오류/);
    if (slug.startsWith("estee")) {
      assert.equal($("#public-prices tbody details").length, 0);
      for (const row of $("#public-prices tbody tr").toArray()) {
        if ($(row).text().includes("이전 기록만 있음")) assert.doesNotMatch($(row).text(), /₩|\$[0-9]/);
      }
      assert.equal($("#public-prices table tr").length,4);
      assert.match($("#public-prices thead").text(),/로그인 전 가격/);
    }
  }
});

test("Do Son labels, metadata and static cross-links identify the selected concentration", () => {
  for (const [path, name, other, strength] of [[edt, "EDT", edp, "EDP"], [edp, "EDP", edt, "EDT"]]) {
    const $ = page(path);
    const ld = $('script[type="application/ld+json"]').toArray().flatMap(el => JSON.parse($(el).text()));
    const web = ld.find(node => node["@type"] === "WebPage");
    const crumb = ld.find(node => node["@type"] === "BreadcrumbList").itemListElement.at(-1);
    $("script, template, [hidden]").remove();
    assert.equal($('link[rel="canonical"]').attr("href"), origin + path);
    assert.equal(web.url, origin + path);
    assert.equal(web.description, $('meta[name="description"]').attr("content"));
    assert.ok($("main").text().includes(web.description));
    assert.equal(crumb.name, $(".breadcrumb span").last().text());
    assert.ok($("h1").text().startsWith("딥티크 도손"));
    assert.ok($("title").text().includes(name + " 75ml"));
    assert.ok(web.description.includes("Eau de Toilette") && web.description.includes("Eau de Parfum"));
    const link = $('main a[href="' + other + '"]');
    assert.equal(link.length, 1);
    assert.ok(link.text().includes(strength));
    assert.equal($("#public-prices .source-price-card").length, 4);
    if (path === edt) assert.doesNotMatch($("main").text(), /DOSONP75CV1/);
    if (!$("#public-prices [data-priced]").length) {
      assert.match($("#public-prices").text(), /현재 이 규격의 공개가를 확인하지 못했습니다/);
      assert.doesNotMatch($("main").text(), /가격 확인 오류|0개 가격/);
      assert.equal($("#public-prices .price-range-grid").length, 0);
    }
  }
});

test("the initial price comparison HTML links to the three exact whisky sizes and keeps Chanel", () => {
  const $ = page("/price-compare");
  $("script, template, [hidden]").remove();
  for (const [slug, label] of [
    ["bleu-de-chanel-edp-100ml", "블루 드 샤넬 EDP 100ml"],
    ["ballantines-21-700ml", "발렌타인 21년 700ml"],
    ["johnnie-walker-blue-label-750ml", "조니워커 블루라벨 750ml"],
    ["royal-salute-21-700ml", "로얄살루트 21년 700ml"],
  ]) {
    const path = "/product/" + slug;
    const link = $('nav.featured-comparisons a[href="' + path + '"]');
    assert.equal(link.length, 1, slug);
    assert.equal(link.find("strong").text(), label);
    assert.equal(page(path)('link[rel="canonical"]').attr("href"), origin + path);
  }
});

test("sitemap dates follow valid observations, not failed attempts or the build clock", () => {
  const source = readFileSync("src/lib/sitemap-dates.ts", "utf8");
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports });
  const { latest, lastPriceObservation } = exports;
  const revision = "2026-12-13T00:00:00+09:00";
  const when = "2026-12-13T01:00:00Z";
  const earlier = "2026-12-12T10:00:00Z";
  const now = Date.parse("2026-12-14T00:00:00Z");
  const observation = (items, status = "ok") => lastPriceObservation({
    sources: { shilla: { status, fetchedAt: when, lastCheckedAt: when, items } },
  }, now);
  assert.equal(latest([revision, observation([])]), revision);
  assert.equal(latest([revision, observation([{ priceKrw: 100 }])]), when);
  assert.equal(observation([{ priceKrw: 100, fetchedAt: earlier }], "error"), earlier);
  assert.equal(observation([{ priceKrw: 100 }], "error"), "");
  assert.equal(observation([{ priceKrw: 100, fetchedAt: earlier }, { priceKrw: 0 },
    { priceKrw: 10, fetchedAt: "invalid" }, { priceKrw: 10, fetchedAt: "2099-01-01" }]), earlier);
});

test("Do Son sitemap dates include the copy revision and keep all four alternate URLs", () => {
  const $ = load(readFileSync("out/sitemap.xml", "utf8"), { xml: true });
  for (const path of [edt, edp, "/price-compare"]) {
    const prefixes = path === "/price-compare" ? [""] : ["", "/en", "/ja", "/zh"];
    for (const prefix of prefixes) {
      const url = $("url").filter((_, el) => $(el).find("loc").text() === origin + prefix + path);
      assert.equal(url.length, 1, prefix + path);
      assert.ok(Date.parse(url.find("lastmod").text()) >= Date.parse("2026-12-13T00:00:00+09:00"));
      if (prefixes.length > 1) {
        const links = url.find("[hreflang]").toArray().map(el => $(el).attr("href"));
        assert.deepEqual(links.sort(), prefixes.map(p => origin + p + path).sort());
      }
    }
  }
});
