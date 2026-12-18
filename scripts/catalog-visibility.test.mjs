import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { load } from "cheerio";

function readModule(name) {
  const exports = {};
  const source = readFileSync("src/lib/" + name + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  runInNewContext(outputText, { exports });
  return exports;
}

const { categories, products } = readModule("site-data");
const { categoryRows } = readModule("category-products");

const photos = JSON.parse(readFileSync("src/lib/category-photos.json", "utf8"));
test("supplemental model photos match a catalog slug and a documented source, without prices", () => {
  for (const [id, photo] of Object.entries(photos)) {
    assert.equal(products.find(p => p.id === id)?.slug, photo.slug);
    const url = new URL(photo.image);
    assert.equal(url.protocol, "https:");
    assert.ok(photo.title);
    assert.ok(!("price" in photo) && !("quotes" in photo));
    assert.ok(!url.username && !url.password);
    if (photo.sourceUrl) {
      const page = new URL(photo.sourceUrl);
      assert.equal(page.protocol, "https:");
      assert.ok(!page.username && !page.password);
      assert.deepEqual(Object.keys(photo).sort(), ["image", "slug", "sourceUrl", "title"]);
    } else if (photo.ssgCode) {
      assert.match(photo.ssgCode, /^\d{12}$/);
      assert.equal(url.hostname, "img.ssgdfs.com");
    } else {
      assert.match(photo.sku, /^\d{12}$/);
      assert.match(url.hostname, /^image[12]\.shilladfs\.com$/);
      assert.ok(url.pathname.includes(photo.sku), photo.slug);
      if (photo.code) assert.match(photo.code, /^\d+$/);
    }
  }
});

test("price updates promote only matching products and never remove the rest of the catalog", () => {
  const [a, b, c] = products;
  const catalog = [{ product: a }, { product: b, imageUrl: "model", example: "model name" }, { product: c }];
  const price = { id: c.id, slug: c.slug, image: "exact" };
  const rows = categoryRows(catalog, [price, { id: b.id, slug: c.slug }]);
  assert.deepEqual(Array.from(rows, r => r.product.id), [c.id, b.id, a.id]);
  assert.equal(rows[0].price, price);
  assert.equal(rows[0].imageUrl, "exact");
  assert.equal(rows[1].price, undefined);
  const updated = categoryRows(catalog, [{ id: b.id, slug: b.slug, image: "fresh" }]);
  assert.equal(updated[0].example, undefined);
  assert.equal(updated[0].imageUrl, "fresh");
  const empty = categoryRows(catalog, []);
  assert.equal(empty.length, 3);
  assert.ok(empty.every(row => !row.price));
  assert.equal(empty[0].imageUrl, "model");
});

test("each registered SKU is visible once without JS, with matching structured data, photo and official links", () => {
  const seen = new Set();
  const stores = ["shilladfs.com", "ssgdfs.com", "lottedfs.com", "hddfs.com"];
  for (const { slug } of categories) {
    const $ = load(readFileSync("out/category/" + slug + "/index.html", "utf8"));
    const nodes = $('script[type="application/ld+json"]').toArray().flatMap(node => JSON.parse($(node).text()));
    const list = nodes.find(node => node["@type"] === "ItemList").itemListElement;
    $("script,template,noscript,[hidden]").remove();
    const cards = $("main article.featured-product-card").toArray();
    assert.equal(cards.length, products.filter(p => p.categorySlug === slug).length, slug);
    assert.equal(list.length, cards.length);
    let unpriced = false;
    for (const [i, card] of cards.entries()) {
      const link = $(card).find(".featured-product-link");
      const href = link.attr("href");
      const product = products.find(p => "/product/" + p.slug === href);
      assert.equal(product.categorySlug, slug);
      assert.ok(!seen.has(href), href);
      seen.add(href);
      assert.equal(list[i].url, "https://www.dfmoa.com" + href);
      assert.equal(list[i].position, i + 1);
      assert.equal(list[i].name, link.find("h3").text());
      assert.ok(existsSync("out" + href + "/index.html"));
      const price = link.find(".featured-product-price");
      if (price.hasClass("no-price")) {
        unpriced = true;
        assert.equal(price.text(), "최근 확인가 없음");
      } else {
        assert.ok(!unpriced, "prices first in " + slug);
        assert.match(price.text(), /₩[\d,]+/);
        assert.ok(Number.isFinite(Date.parse(price.find("time").attr("datetime"))));
      }
      const src = link.find(".featured-product-image img").attr("src");
      if (src.startsWith("/")) {
        assert.ok(src.startsWith("/images/catalog/") || src.startsWith("/images/categories/"), src);
        assert.ok(existsSync("out" + src), src);
        assert.match(link.find("small").text(), /예시/);
      } else {
        assert.equal(new URL(src).protocol, "https:");
        const host = new URL(src).hostname;
        if (!stores.some(store => host === store || host.endsWith("." + store))) {
          const photo = photos[product.id];
          assert.ok(photo?.sourceUrl && photo.slug === product.slug, href);
          assert.equal(src, photo.image);
          assert.equal(link.find(".category-model").text(), "모델 예시");
          assert.equal(link.find(".featured-product-image img").attr("alt"), photo.title);
          assert.equal(link.find(".featured-product-image img").attr("referrerpolicy"), "no-referrer");
        }
      }
      assert.match($(card).find(".category-official summary").text(), /공식몰 확인/);
      const urls = $(card).find(".category-official a").toArray().map(a => {
        assert.match($(a).attr("rel"), /noopener/);
        const url = new URL($(a).attr("href"));
        assert.equal(url.protocol, "https:");
        if ($(a).text().includes("검색")) assert.ok([...url.searchParams.values()].includes(product.query), href);
        return url.hostname;
      });
      assert.deepEqual(urls.sort(), ["kor.lottedfs.com", "m.hddfs.com", "www.shilladfs.com", "www.ssgdfs.com"]);
    }
  }
  assert.equal(seen.size, products.length);
});
