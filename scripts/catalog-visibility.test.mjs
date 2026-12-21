import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { load } from "cheerio";
import { preparePriceSnapshot } from "../src/lib/product-offer-validation.mjs";

function readModule(name, imports = {}) {
  const exports = {};
  const source = readFileSync("src/lib/" + name + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  runInNewContext(outputText, { exports, require: id => {
    assert.ok(Object.hasOwn(imports, id), id);
    return imports[id];
  } });
  return exports;
}

const { categories, products } = readModule("site-data");
const { categoryRows } = readModule("category-products");

const photos = JSON.parse(readFileSync("src/lib/category-photos.json", "utf8"));
const { searchModelPhotos } = readModule("catalog-photo", { "./category-photos.json": { default: photos } });

test("search examples require the exact catalog ID and slug and carry only the photo and caption", () => {
  const examples = searchModelPhotos(products, {});
  for (const product of products) {
    const photo = photos[product.id];
    if (!photo || photo.slug !== product.slug) {
      assert.equal(examples[product.id], undefined);
      continue;
    }
    const example = examples[product.id];
    assert.deepEqual(Object.keys(example).sort(), ["image", "title"]);
    assert.equal(example.image, photo.image);
    assert.equal(example.title, photo.title);
    const different = { ...product, slug: product.slug + "-set" };
    assert.equal(searchModelPhotos([different], {})[product.id], undefined);
  }
});

test("a saved photo takes precedence in search even when there is no current offer", () => {
  const saved = Object.fromEntries(products.map(p => [p.id, "/saved/" + p.slug + ".jpg"]));
  assert.equal(Object.keys(searchModelPhotos(products, saved)).length, 0);
});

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

test("Korean detail pages keep exact photos first and label model examples only in the summary", () => {
  for (const product of products) {
    const file = "data/prices/" + product.id + ".json";
    const snapshot = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    const exact = snapshot?.productId === product.id && snapshot.productSlug === product.slug
      ? preparePriceSnapshot(product, snapshot).productImage?.imageUrl : undefined;
    const model = photos[product.id];
    const $ = load(readFileSync("out/product/" + product.slug + "/index.html", "utf8"));
    const panel = $(".meta-panel");
    const image = panel.find(".detail-product-visual img");
    const caption = panel.find(".detail-product-visual small");
    if (exact) {
      assert.equal(image.attr("src"), exact, product.slug);
      assert.equal(caption.length, 0);
    } else if (model?.slug === product.slug) {
      assert.equal(image.attr("src"), model.image, product.slug);
      assert.equal(image.attr("referrerpolicy"), "no-referrer");
      assert.match(image.attr("alt"), /모델 예시/);
      assert.match(caption.text(), /모델 예시.*구성/);
      assert.equal($("img").filter((_, el) => $(el).attr("src") === model.image).length, 1);
      assert.ok(!$('script[type="application/ld+json"]').text().includes(model.image));
    } else {
      assert.equal(image.length, 0, product.slug);
      assert.equal(caption.length, 0);
      assert.equal(panel.find(".meta-product-name").text(), product.query);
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
