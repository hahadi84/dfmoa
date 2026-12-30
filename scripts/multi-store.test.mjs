import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { comparisonStores, comparisonWindow, morningTargets } from "./price-priority.mjs";
import { comparisonReview, validateReview } from "./price-review.mjs";
import { shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { readShillaListingPrices, shillaResultPrice } from "../src/lib/shilla-listing-price.mjs";
import { SHINSEGAE_HOME, whiskyPilot } from "../src/lib/whisky-pilot.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";

const royal = { skuNo: "110231000020", code: "5081230", userPrice: { guestPrice: 167.2 } };
const royalCard = '<li class="product_box"><a data-code="5081230"></a><strong class="info_brand">로얄살루트</strong>' +
  '<p class="info_name">로얄살루트 21년 700ml</p><div class="info_price"><i class="strike">$176</i>' +
  '<p class="p_sum"><strong>$120.38</strong><i>160,761원</i></p></div></li>';

test("Royal Salute prices come from the exact public card, never the search feed amount", async () => {
  const url = "https://www.shilladfs.com/estore/kr/ko/b/royalsalute";
  const read = async html => shillaResultPrice(royal, 1335.4, await readShillaListingPrices([royal],
    async address => { assert.equal(address, url); return html; }));
  const price = await read(royalCard);
  assert.deepEqual([price.priceUsd, price.priceKrw, price.priceEvidenceUrl], [120.38, 160761, url]);
  for (const html of ["", royalCard.replace("5081230", "5081231"), royalCard.replace("700ml", "피티드 블렌드 700ml"),
    royalCard.replace("p_sum", "hidden_price"), royalCard.replace("</li>", "회원가</li>"),
    royalCard.replace("</li>", '<img alt="일시품절"></li>'), royalCard.replace("</li>", "재입고알림</li>"),
    royalCard + royalCard.replace("160,761", "160,760")]) assert.equal(await read(html), null);
  assert.equal(shillaResultPrice(royal, 1335.4, null), null);
  assert.equal(shillaResultPrice({ ...royal, code: "other" }, 1335.4, new Map([[royal.skuNo, price]])), null);
});

test("whole dollar public prices drop fractional won while leaving hidden discounts separate", () => {
  const price = shillaResultPrice({ skuNo: "001810000515", userPrice: { salePrice: 209 }, discountPrice: 121.22 }, 1335.4);
  assert.deepEqual([price.priceUsd, price.priceKrw, price.conditionalPriceUsd], [209, 279098, 121.22]);
});

const cream = { id: "p20", slug: "kiehls-ultra-facial-cream-125ml", volume: "125ml", brand: "Kiehl's", query: "키엘 125ml" };
const detail = shinsegaeDetail(cream.id);
const creamCard = `<div class="prodCont"><a onclick="goDetail({goos_cd:'${detail.code}'})"
  data-prop-item_id="${detail.code}" data-prop-item_ref_no="${detail.ref}" data-prop-item_final_price_krw="1"></a>
  <span class="brandName">키엘</span><span class="prodName">울트라 훼이셜 크림 125ML</span>
  <span class="saleDollar">$60</span><i class="saleWon">80,124원</i></div>`;

test("one existing public listing can supply another verified SKU without a second request", async () => {
  const bottle = whiskyPilot.p25;
  const featured = `<div class="prodCont"><a onclick="goDetail({goos_cd:'${bottle.ssgCode}'})"></a>
    <span class="brandName">${bottle.brand}</span><span class="prodName">${bottle.title}</span>
    <span class="saleDollar">$100</span><i class="saleWon">133,540원</i></div>`;
  async function check(html) {
    const requests = [];
    const collect = createRetailerCollector(async url => {
      if (url.endsWith("robots.txt")) return new Response("User-agent: *\nAllow: /");
      requests.push(url);
      return url === SHINSEGAE_HOME ? new Response(featured + html) : new Response("", { status: 406 });
    });
    const [first] = await collect({ id: "p25", query: "발렌타인" }, ["shinsegae"]);
    const [second] = await collect(cream, ["shinsegae"]);
    const source = filterVerifiedSnapshot(cream, { sources: { shinsegae: second } }).sources.shinsegae;
    return { first, source, requests };
  }
  const { first, source, requests } = await check(creamCard);
  assert.deepEqual(requests, [SHINSEGAE_HOME]);
  assert.equal(source.items[0].priceKrw, 80124);
  assert.equal(source.items[0].priceEvidenceUrl, SHINSEGAE_HOME);
  assert.equal(source.items[0].fetchedAt, first.fetchedAt);
  for (const html of [creamCard.replace(detail.ref, "other"), creamCard.replace("125ML", "50ML"),
    creamCard.replace("키엘", "다른 브랜드"), creamCard.replace("$60", "회원가 $60"),
    creamCard.replace("</div>", "일시품절</div>"), creamCard.replace('class="saleWon"', 'hidden class="saleWon"'),
    creamCard + creamCard.replace("80,124", "80,123")]) {
    const result = await check(html);
    assert.equal(result.source.items.length, 0);
    assert.deepEqual(result.requests, [SHINSEGAE_HOME, detail.url]);
  }
});

test("a second option is not a second shop and the comparison window is independent of expiry", () => {
  const now = Date.parse("2026-12-10T07:00:00Z");
  const item = { brand: "키엘", title: "울트라 훼이셜 크림 125ML", priceBasis: "guest", priceUsd: 60, priceKrw: 80124 };
  const a = { ...item, id: "shilla-053810000378", manufacturerRef: "S0666105",
    priceEvidenceUrl: "https://www.shilladfs.com/estore/kr/ko/p/4141165", fetchedAt: new Date(now).toISOString() };
  const b = { ...item, id: "shinsegae-" + detail.code, manufacturerRef: detail.ref,
    priceEvidenceUrl: detail.url, fetchedAt: new Date(now - 86400000).toISOString() };
  const raw = { productId: cream.id, productSlug: cream.slug, sources: {
    shilla: { status: "ok", items: [a, a] }, shinsegae: { status: "ok", items: [b] },
  } };
  assert.equal(comparisonStores(cream, raw, now).size, 2);
  assert.equal(comparisonWindow(cream, raw, now).pairUntil, null);
  assert.equal(comparisonWindow(cream, raw, now).otherStoreDeadline("shilla"), now);
  assert.equal(comparisonWindow(cream, raw, now).otherStoreDeadline("shinsegae"), now + 86400000);
  assert.equal(comparisonStores(cream, raw, now + 72 * 3600000 + 1).size, 0);
  b.fetchedAt = new Date(now - 86400001).toISOString();
  assert.equal(comparisonStores(cream, raw, now).size, 1);
  assert.ok(comparisonReview([cream], () => raw, now).includes(detail.url));
  const end = now + 86400000;
  raw.sources.shinsegae = { status: "error", error: "request_failed_406", queryAttempted: true,
    searchUrl: detail.url, fetchedAt: new Date(end).toISOString(), items: [] };
  assert.equal(comparisonWindow(cream, raw, end).pairUntil, end);
  assert.equal(comparisonWindow(cream, raw, end + 1).pairUntil, null);
  assert.equal(comparisonWindow(cream, { ...raw, productSlug: "other" }, now).pairUntil, null);
  const review = comparisonReview([cream], () => raw, end);
  assert.match(review, /2026-12-11 16:00 KST까지/);
  assert.match(review, /신세계 상세 406 · 상품 코드 104050100240 · 품번 S0666100/);
  assert.match(review, /dispctg\/brand\/kiehls/);
  raw.sources.shinsegae.queryAttempted = false;
  const late = comparisonReview([cream], () => raw, end + 1);
  assert.doesNotMatch(late, /406/);
  assert.match(late, /두 곳 모두 재확인/);
});

test("a reviewed bottle requires the exact shop, name, URL, guest price and review time", () => {
  const product = { id: "p26", brand: "Johnnie Walker", query: "조니워커 블루라벨 750ml", volume: "750ml" };
  const row = { productId: "p26", id: "review-p26-lotte", brand: "조니워커", title: "조니워커 블루 라벨 750ml",
    store: "lotte", url: "https://kor.lottedfs.com/kr/search?comSearchWord=" + encodeURIComponent(product.query),
    soldOut: false, priceBasis: "guest", priceUsd: 157.99, priceKrw: 210980, checkedAt: "2026-12-29T05:53:59+09:00" };
  const check = patch => validateReview({ ...row, ...patch }, product, Date.parse(row.checkedAt));
  check({});
  for (const patch of [{ title: product.query }, { store: "shinsegae" }, { url: row.url + "1" },
    { priceBasis: "member" }, { soldOut: true }, { checkedAt: "2026-12-25T05:53:59+09:00" }]) assert.throws(() => check(patch));
});

test("the morning plan pairs a recently verified second retailer once, without reviving expired or sold-out quotes", () => {
  const product = { id: "p15", brand: "Maison Margiela", slug: "maison-margiela-lazy-sunday-morning-100ml", volume: "100ml" };
  const now = Date.parse("2026-12-10T07:00:00Z");
  const listing = shinsegaeDetail(product.id);
  const item = { id: "shinsegae-" + listing.code, manufacturerRef: listing.ref, priceEvidenceUrl: listing.url,
    title: "레플리카 레이지 선데이 모닝 향수 EDT 100ml", brand: "Maison Margiela Fragrances",
    priceBasis: "guest", priceKrw: 180279, priceUsd: 135, fetchedAt: new Date(now - 3600000).toISOString() };
  const raw = { productId: product.id, productSlug: product.slug,
    sources: { shinsegae: { status: "ok", items: [item] } } };
  const plan = (at, priority = []) => morningTargets([product], priority, () => raw, at);
  assert.deepEqual(plan(now), [product]);
  assert.deepEqual(plan(now, [{ product, reason: "current" }]), [product]);
  assert.deepEqual(plan(now + 86400000), []);
  raw.sources.shilla = { status: "error", error: "sold_out", items: [] };
  assert.deepEqual(plan(now), []);
});
