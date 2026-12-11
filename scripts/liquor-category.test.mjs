import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "cheerio";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";

test("the liquor category links directly to all three bottles in the exported HTML", () => {
  const $ = load(readFileSync("out/category/liquor/index.html", "utf8"));
  const nodes = $('script[type="application/ld+json"]').toArray().flatMap(node => JSON.parse($(node).text()));
  const itemList = nodes.find(node => node["@type"] === "ItemList");
  $("script, template, noscript, [hidden]").remove();
  const cards = $("main a.featured-product-link").toArray().map(a => ({
    name: $(a).find("h3").text(), url: "https://www.dfmoa.com" + $(a).attr("href"),
  }));
  assert.deepEqual(itemList.itemListElement.map(({ name, url }) => ({ name, url })), cards);
  for (const [slug, name] of [
    ["ballantines-21-700ml", "발렌타인 21년 700ml"],
    ["johnnie-walker-blue-label-750ml", "조니워커 블루라벨 750ml"],
    ["royal-salute-21-700ml", "로얄살루트 21년 700ml"],
  ]) {
    const path = "/product/" + slug;
    const link = $("main a").filter((_, a) => $(a).attr("href") === path);
    assert.equal(link.length, 1, path);
    assert.ok(link.text().includes(name), name);
    const detail = load(readFileSync("out" + path + "/index.html", "utf8"));
    assert.equal(detail('link[rel="canonical"]').attr("href"), "https://www.dfmoa.com" + path);
    assert.ok(detail("h1").text().includes(name), name);
  }
});

test("a cheaper peated Royal Salute cannot become the Signature Blend category price", () => {
  const product = { id: "p29", volume: "700ml", brand: "Royal Salute" };
  const item = { id: "shilla-110231000020", brand: "로얄살루트", title: "로얄살루트 21년 700ml",
    priceBasis: "guest", priceKrw: 153331, priceUsd: 116.16 };
  const cheaper = { ...item, id: "shilla-110231000021", priceKrw: 110000 };
  const items = [item, cheaper, { ...item, title: "로얄살루트 21년 피티드 블렌드 700ml" }];
  const verified = filterVerifiedSnapshot(product, { sources: { shilla: { items } } });
  assert.deepEqual(verified.sources.shilla.items.map(row => row.id), [item.id]);
});
