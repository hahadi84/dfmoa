import assert from "node:assert/strict";
import test from "node:test";
import { preparePriceSnapshot, retainProductImage } from "../src/lib/product-offer-validation.mjs";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";

const now = Date.parse("2026-12-15T10:00:00+09:00");
const product = { id: "p25", slug: "ballantines-21-700ml", volume: "700ml", brand: "Ballantines" };
const bottle = {
  id: "shilla-046131000043", title: "발렌타인 21년 700ml", brand: "발렌타인",
  priceEvidenceUrl: "https://www.shilladfs.com/estore/kr/ko/b/ballantine",
  imageUrl: "https://image2.shilladfs.com/files/product/046131000043.jpg",
  priceBasis: "guest", priceKrw: 145815, priceUsd: 110.5, fetchedAt: "2026-12-14T18:55:00+09:00",
};
function feed(p, ...items) {
  return { productId: p.id, productSlug: p.slug, sources: {
    shilla: { store: "shilla", status: items.length ? "ok" : "error", items,
      fetchedAt: items[0]?.fetchedAt ?? new Date(now).toISOString(), error: items.length ? null : "sold_out" },
  } };
}

test("a sold-out retailer's product photo survives a change of cheapest seller, independently of prices", () => {
  for (const [p, item] of [[product, bottle], [
    { ...product, id: "p29", slug: "royal-salute-21-700ml", brand: "Royal Salute" },
    { ...bottle, id: "shilla-110231000020", brand: "로얄살루트", title: "로얄살루트 21년 700ml",
      imageUrl: "https://image2.shilladfs.com/files/product/110231000020.jpg" },
  ]]) {
    const raw = feed(p, item);
    const view = preparePriceSnapshot(p, raw, now);
    assert.equal(view.productImage.imageUrl, item.imageUrl);
    assert.deepEqual(view.sources.shilla.items, []);
    assert.deepEqual(view.sources.lotte.items.map(i => i.priceKrw), [p.id === "p25" ? 148715 : 170831]);
    assert.deepEqual(view.sources.shinsegae.items.map(i => i.priceKrw), [p.id === "p25" ? 148941 : 164746]);
    assert.equal(view.sources.lotte.items[0].imageUrl, undefined);
    assert.equal(raw.sources.shilla.items[0], item);
  }
});

test("all sellers sold out keeps the exact size photo with zero sale offers", () => {
  const p = { id: "p1", slug: "creed-aventus-50ml", brand: "Creed", volume: "50ml" };
  const creed = { ...bottle, id: "shilla-162513000012", title: "AVENTUS 50ml", brand: "크리드",
    manufacturerRef: "1105042", imageUrl: "https://image2.shilladfs.com/files/product/162513000012.jpg" };
  const view = preparePriceSnapshot(p, feed(p, creed), now);
  assert.equal(view.productImage.imageUrl, creed.imageUrl);
  assert.ok(Object.values(view.sources).every(source => !source.items.length));
  assert.equal(preparePriceSnapshot(p, feed(p, { ...creed, title: "AVENTUS 100ml" }), now).productImage, undefined);
});

test("two empty daily collections retain only the photo and identity, never a price or date", () => {
  let saved = feed(product, bottle);
  for (let day = 0; day < 2; day++) {
    const empty = mergeSnapshotAfterFailure(saved, feed(product));
    saved = JSON.parse(JSON.stringify(retainProductImage(product, empty, saved)));
    assert.equal(saved.productImage.imageUrl, bottle.imageUrl);
    assert.ok(!Object.keys(saved.productImage).some(k => /priceKrw|priceUsd|fetchedAt|status/.test(k)));
    assert.deepEqual(saved.sources.shilla.items, []);
    assert.equal(saved.fetchedAt, null);
  }
  // Model two empty collections with no subsequent manual price observation.
  const later = preparePriceSnapshot(product, saved, now + 30 * 86400000, []);
  assert.equal(later.productImage.imageUrl, bottle.imageUrl);
  assert.deepEqual(later.sources.shilla.items, []);
});

test("an incorrect SKU, variant, URL or unrelated snapshot cannot replace a verified photo", () => {
  const previous = feed(product, bottle);
  const empty = feed(product);
  const saved = retainProductImage(product, empty, previous);
  for (const patch of [
    { id: "shilla-99999" }, { title: "발렌타인 21년 말본 에디션 700ml" },
    { imageUrl: "https://image2.shilladfs.com.invalid/other.jpg" }, { imageUrl: "data:,other" },
  ]) {
    const bad = { ...saved, productImage: { ...saved.productImage, ...patch } };
    assert.equal(preparePriceSnapshot(product, bad, now).productImage, undefined);
  }
  assert.equal(retainProductImage(product, empty, { ...previous, productSlug: "other" }).productImage, undefined);
  const updated = { ...bottle, imageUrl: bottle.imageUrl + "?v=2", fetchedAt: new Date(now).toISOString() };
  const restocked = retainProductImage(product, feed(product, updated), saved);
  assert.equal(preparePriceSnapshot(product, restocked, now).productImage.imageUrl, updated.imageUrl);
  assert.equal(preparePriceSnapshot(product, restocked, now).sources.shilla.items.length, 1);
});
