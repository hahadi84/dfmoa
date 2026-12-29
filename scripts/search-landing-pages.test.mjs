import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { load } from "cheerio";
import ts from "typescript";

const origin = "https://www.dfmoa.com";
const edt = "/product/diptyque-do-son-75ml";
const edp = "/product/diptyque-do-son-edp-75ml";
const page = path => load(readFileSync("out" + path + "/index.html", "utf8"));

test("Korean search and budget pages have distinct, indexable titles and share their own URLs", () => {
  const home = page("");
  const compare = page("/price-compare");
  for (const [$, path, intent] of [[home, "", /상품 검색/], [compare, "/price-compare", /예산별/]]) {
    const url = origin + path;
    const description = $('meta[name="description"]').attr("content");
    assert.equal($("h1").length, 1);
    assert.match($("h1").text(), intent);
    assert.match($("title").text(), intent);
    assert.doesNotMatch($("title").text(), /면세모아.*면세모아/);
    assert.doesNotMatch($('meta[name="robots"]').attr("content") ?? "", /noindex/i);
    assert.equal($('link[rel="canonical"]').attr("href"), url);
    assert.equal($('meta[property="og:url"]').attr("content"), url);
    for (const key of ['property="og:title"', 'name="twitter:title"']) {
      assert.match($(`meta[${key}]`).attr("content"), intent);
    }
    assert.equal($('meta[property="og:description"]').attr("content"), description);
    assert.equal($('meta[name="twitter:description"]').attr("content"), description);
  }
  assert.match(home('meta[name="description"]').attr("content"), /브랜드.*상품명.*용량/);
  assert.equal(home('.home-search form[action="/search"] input[name="q"]').length, 1);
  assert.match(compare('meta[name="description"]').attr("content"), /예산.*판매처/);
  assert.match(compare(".comparison-page > .page-description").text(), /예산.*72시간.*판매처/);
  assert.equal(compare('[aria-label="상품당 예산"] button').length, 4);
  const breadcrumb = compare('script[type="application/ld+json"]').toArray()
    .flatMap(el => JSON.parse(compare(el).text())).find(item => item["@type"] === "BreadcrumbList");
  const last = breadcrumb.itemListElement.at(-1);
  assert.equal(last.name, compare("h1").text());
  assert.equal(last.name, compare(".breadcrumb span").last().text());
  assert.equal(last.item, origin + "/price-compare");
});

test("Do Son sizes have separate canonical addresses, references, and navigation", () => {
  const edt50 = "/product/diptyque-do-son-edt-50ml";
  const edt100 = "/product/diptyque-do-son-edt-100ml";
  for (const path of [edt, edp, edt50, edt100]) {
    const $ = page(path);
    const description = $('meta[name="description"]').attr("content");
    const web = $('script[type="application/ld+json"]').toArray().flatMap(el => JSON.parse($(el).text()))
      .find(node => node["@type"] === "WebPage");
    assert.equal(web.url, origin + path);
    assert.equal(web.description, description);
    assert.equal($('link[rel="canonical"]').attr("href"), origin + path);
    const share = new URL($('meta[property="og:image"]').attr("content"));
    assert.equal(share.origin, origin);
    assert.ok(existsSync("out" + share.pathname), path);
    const photo = new URL(web.image);
    assert.equal(photo.protocol, "https:");
    if (photo.origin === origin) assert.ok(existsSync("out" + photo.pathname), path);
    if (path === edt50 || path === edt100) assert.match(description, path === edt50 ? /DOSON50V2/ : /DOSON100V2/);
    const links = $(".product-spec-links a").toArray().map(el => $(el).attr("href"));
    assert.deepEqual(links.slice().sort(), [edt, edp, edt50, edt100].filter(other => other !== path).sort());
    if (path !== edt) assert.equal(links.at(-1), edt);
    assert.doesNotMatch($("#public-prices").text(), path === edt50 ? /DOSON100V2|DOSONP75CV1/ : /DOSON50V2/);
  }
});

test("product recommendations never link to themselves, repeat another size or lead to missing pages", () => {
  const names = readdirSync("out/product", { withFileTypes: true }).filter(entry => entry.isDirectory());
  assert.ok(names.length >= 118);
  for (const { name } of names) {
    const path = "/product/" + name;
    const $ = page(path);
    const recommendations = $('section[aria-labelledby="related-products"] a[href^="/product/"]');
    const links = recommendations.toArray().map(el => $(el).attr("href"));
    assert.equal(links.length, 3, path);
    assert.equal(new Set(links).size, links.length, path);
    for (const href of links) {
      assert.notEqual(href, path);
      assert.equal($('.product-spec-links a[href="' + href + '"]').length, 0, path);
      assert.ok(existsSync("out" + href + "/index.html"), href);
    }
    assert.doesNotMatch($('meta[name="description"]').attr("content"), /용량·재고·최종 결제액/);
  }
});

test("Citizen model suffixes lead to separate searches and dated whisky reviews stay outside current prices", () => {
  const watch = page("/product/citizen-tsuyosa-nj015");
  assert.match(watch('meta[name="description"]').attr("content"), /NJ0150-81L.*블루.*NJ0150-81Z.*옐로/);
  for (const ref of ["NJ0150-81L", "NJ0150-81Z"]) {
    const href = watch('.model-checks a[aria-label="' + ref + ' 신라면세점 검색"]').attr("href");
    assert.equal(new URL(href).searchParams.get("text"), ref);
  }
  for (const [slug, previous] of [["royal-salute-21-700ml", "164,571"], ["ballantines-21-700ml", "148,907"]]) {
    const $ = page("/product/" + slug);
    assert.equal($("#purchase-comparison").length, 1);
    assert.ok(!$("#purchase-comparison").text().includes(previous));
    assert.doesNotMatch($("#purchase-comparison").text(), /2,571/);
    assert.ok($("details").text().includes(previous));
  }
});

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
