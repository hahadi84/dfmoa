import test from "node:test";
import assert from "node:assert/strict";
import { normalizeShillaSnapshotItem, shillaGuestPrice } from "../src/lib/guest-price.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";
import { createRetailerCollector } from "./retailer-snapshot.mjs";

test("Shilla keeps the guest price separate from its unconfirmed discount", () => {
  const price = shillaGuestPrice({ userPrice: { salePrice: 209 }, discountPrice: 114.95 }, 1324.70);
  assert.equal(price.priceUsd, 209);
  assert.equal(price.priceKrw, 276862);
  assert.equal(price.conditionalPriceUsd, 114.95);
  assert.equal(price.conditionalPriceKrw, 152274);
  assert.equal(price.discountRate, null);
  assert.equal(shillaGuestPrice({ discountPrice: 114.95 }, 1324.70), null);
  assert.equal(shillaGuestPrice({ userPrice: { guestPrice: 200, salePrice: 209 } }, 1324.70).priceUsd, 200);
  assert.equal(shillaGuestPrice({ userPrice: { salePrice: 209 }, discountPrice: 209 }, 1324.70).conditionalPriceKrw, undefined);
});

test("an old Shilla observation is corrected once and keeps its original observation time", () => {
  const old = { priceUsd: 114.95, priceKrw: 152274, regularUsdPrice: 209, discountRate: 45, fetchedAt: "2026-12-03T02:18:52+09:00" };
  const corrected = normalizeShillaSnapshotItem(old);
  assert.equal(corrected.priceKrw, 276862);
  assert.equal(corrected.conditionalPriceKrw, old.priceKrw);
  assert.equal(corrected.discountRate, null);
  assert.equal(corrected.fetchedAt, old.fetchedAt);
  assert.deepEqual(normalizeShillaSnapshotItem(corrected), corrected);
  assert.equal(normalizeShillaSnapshotItem({ priceUsd: 114.95, priceKrw: 152274 }), null);
});

test("Lotte, Hyundai and Shinsegae use visible guest prices and skip conditional-only cards", async () => {
  const product = { id: "p29", query: "로얄살루트 21년 700ml", brand: "로얄살루트", volume: "700ml" };
  const variants = ["", "회원가 보기", "쿠폰 적용가", "로그인 후 할인율 확인"];
  const html = {
    lotte: '<ul id="unitStyleList">' + variants.map((label, index) => `<li><a class="unit_link" data-prdno="${index + 1}"></a>
      <div class="unit_info"><b class="brand">로얄살루트</b><span class="name">${product.query}</span></div>
      <div class="unit_price"><span class="price02">$90</span><span class="price03">120,000원</span></div>${label}</li>`).join("") + "</ul>",
    hyundai: "<ul>" + variants.map((label, index) => `<li><div class="prd_tit2" data-gooscd="${index}" data-goosnm="${product.query}" data-brannm="로얄살루트">
      <a href="/product/${index}"></a><span class="sale" data-price="50">$90</span><span class="won" data-price="66000">120,000원</span></div>${label}</li>`).join("") + "</ul>",
    shinsegae: "<ul>" + variants.map((label, index) => `<li><b class="brand">로얄살루트</b><div><a href="/kr/goos/view/${index}"><strong class="name">${product.query}</strong></a></div><span>$90</span><span>120,000원</span><i style="display:none">$50</i>${label}</li>`).join("") + "</ul>",
  };
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    return new Response(url.includes("lotte") ? html.lotte : url.includes("ssgdfs") ? html.shinsegae : html.hyundai);
  });
  for (const source of await collect(product)) {
    const [item] = source.items;
    assert.deepEqual(source.items.map(row => [row.priceUsd, row.priceKrw, row.priceBasis]), [[90, 120000, "guest"]], source.store);
    const unverified = { ...item, priceBasis: undefined };
    const snapshot = filterVerifiedSnapshot(product, { sources: { [source.store]: { items: [item, unverified] } } });
    assert.deepEqual(snapshot.sources[source.store].items, [item]);
  }
});
