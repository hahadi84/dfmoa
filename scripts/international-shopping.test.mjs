import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { load } from "cheerio";

function readModule(name, dependencies = {}) {
  const source = readFileSync("src/lib/" + name + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => dependencies[key] });
  return exports;
}

const { categories, products } = readModule("site-data");
const intl = readModule("international");
const names = readModule("international-products", {
  "./international": intl, "./international-whisky": readModule("international-whisky"),
});
const { searchTravelProducts } = readModule("traveler-search", { "./international-products": names });
const locales = ["en", "ja", "zh"];
const html = path => load(readFileSync("out" + path + "/index.html", "utf8"));

test("international product queries respect strength, exact size and model", () => {
  for (const [query, ids] of [
    ["杜桑７５毫升", ["p9", "p116"]], ["ドソン EDT 75ml", ["p9"]], ["Diptyque Do Son EDP 75 ml", ["p116"]],
    ["科颜氏125毫升", ["p20"]], ["Kiehl’s 125ml refill", []], ["キールズ 125ml", ["p20"]],
    ["CREED 150ml", []], ["アドバンス ナイト リペア 100ml", ["p17"]], ["小棕瓶 100ml", ["p17"]],
    ["ジョニーウォーカー 750ml", ["p26"]], ["蓝方 750ml", ["p26"]], ["Ballantines 21 700ml", ["p25"]],
    ["ソニー wf-1000xm5", ["p101"]], ["Sony WH1000XM5", ["p92"]],
  ]) assert.deepEqual(Array.from(searchTravelProducts(query, products), p => p.id), ids, query);
  for (const product of products.filter(p => intl.internationalProductIds.includes(p.id))) {
    for (const locale of locales) {
      const label = names.productName(product, locale);
      assert.doesNotMatch(label, /[가-힣]/);
      assert.deepEqual(Array.from(searchTravelProducts(label, products), p => p.id), [product.id], label);
    }
  }
});

test("each category keeps its own local artwork even when it has no current price", () => {
  const home = html("");
  const directory = html("/category");
  for (const { slug } of categories) {
    const src = "/images/categories/" + slug + ".webp";
    const link = 'a[href="/category/' + slug + '"] .category-picture img';
    assert.equal(home(".home-categories " + link).attr("src"), src);
    assert.equal(directory(".category-index-grid " + link).attr("src"), src);
    assert.equal(readFileSync("out" + src).toString("ascii", 8, 12), "WEBP");
    assert.match(readFileSync("out/placeholders/" + slug + ".svg", "utf8"), /<svg\s/);
    assert.equal(home('.home-shelf img[src="' + src + '"]').length, 0);
  }
});

test("international shelves use the Korean shelf order, amount and observation timestamp", () => {
  const korean = html("");
  const read = $ => $(".home-shelf article a").toArray().map(link => [
    $(link).attr("href").split("/").pop(), $(link).find("strong").text(), $(link).find("time").attr("datetime"),
  ]);
  const expected = read(korean);
  for (const locale of locales) {
    const home = html("/" + locale);
    assert.deepEqual(read(home), expected, locale);
    assert.equal(home("main h1").length, 1);
    assert.equal(home(".intl-directory li a").length, intl.internationalProductIds.length);
    for (const [slug, amount, stamp] of expected) {
      const product = products.find(p => p.slug === slug);
      const href = names.localizedProductPath(product, locale);
      assert.equal(home('.home-shelf a[href="' + href + '"]').length, 1);
      if (!intl.internationalProductIds.includes(product.id)) continue;
      const detail = html(href);
      assert.equal(detail("#public-prices .metric-value").first().text(), amount, href);
      assert.equal(detail("#public-prices .metric-copy time").first().attr("datetime"), stamp, href);
    }
  }
});

test("each translated detail shows the right summary for its number of verified retailers", () => {
  for (const locale of locales) {
    for (const product of products.filter(p => intl.internationalProductIds.includes(p.id))) {
      const href = names.localizedProductPath(product, locale);
      const $ = html(href);
      const section = $("#public-prices");
      const count = section.find("[data-priced]").length;
      assert.equal(section.find(".source-price-card").length, 4, href);
      assert.equal(section.find(".price-range-single").length, Number(count === 1), href);
      assert.equal(section.find(".price-range-grid").length, Number(count > 1), href);
      assert.equal(section.find(".intl-missing").length, Number(!count), href);
      section.find("time").each((_, time) => {
        const stamp = $(time).attr("datetime");
        const display = new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", hour12: false,
        }).format(new Date(stamp));
        assert.equal($(time).text(), display + " KST", href);
      });
    }
  }
});
