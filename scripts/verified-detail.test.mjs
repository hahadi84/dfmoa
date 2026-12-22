import test from "node:test";
import assert from "node:assert/strict";
import { readShillaDetail } from "./shilla-detail.mjs";
import { shillaDetail, shinsegaeDetail } from "../src/lib/shinsegae-product-details.mjs";
import { filterVerifiedSnapshot, hasPublicPriceEvidence, isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { mergeSnapshotAfterFailure } from "./search-demand.mjs";
import { tsuyosaCandidate } from "../src/lib/tsuyosa.mjs";
import { normalizeCatalogText, catalogSizes } from "../src/lib/catalog-text.mjs";

const time = "2026-12-15T08:56:49+09:00";
const cream = { id: "p20", brand: "Kiehl's", volume: "125ml" };
const examples = [
  [cream, "키엘", "울트라 훼이셜 크림 125ml", "S0666105", "053810000378"],
  [{ id: "p117", brand: "Diptyque", volume: "50ml" }, "딥티크", "오 드 뚜왈렛 도손 50ml", "DOSON50V2", "064113000598"],
  [{ id: "p118", brand: "Diptyque", volume: "100ml" }, "딥티크", "오 드 뚜왈렛 도손 100ml", "DOSON100V2", "064113000599"],
];

function fixture([product, brand, title, ref, sku]) {
  return `<div class="pro_detail"><div class="pro_info">
    <div class="brand-info"><span class="bname-ko">${brand}</span></div>
    <p class="info_name">${title}</p>
    <div class="pro_price_offer">
      <div class="pro_offer_group2"><div class="offer_cont">로그인 후 최종 할인가 확인</div></div>
      <div class="pro_offer_group2"><div class="offer_cont"><span class="dollar">$60</span>
        <span class="local">(<em>79,890</em>원)</span></div></div>
    </div></div><div class="pro_info">다른 용량 선택</div></div>
    <div class="product_info_number"><div class="product_number"><ul>
      <li><strong class="number_title">REF.NO</strong><span class="number_text">${ref}</span></li>
      <li><strong class="number_title">SKU.NO</strong><span class="number_text">${sku}</span></li>
    </ul></div></div>
    <div class="pro_top_btnarea"><div class="pro_total_info">
      <div class="add_remove code${shillaDetail(product.id).code}"></div><div class="total_sum"></div>
    </div><button>바로구매</button></div>`;
}

test("Shilla public detail requires one visible guest amount and the registered reference, SKU, size and brand", () => {
  for (const example of examples) {
    const [product, brand, title, ref, sku] = example;
    const html = fixture(example);
    const item = readShillaDetail(html, product, time);
    assert.equal(item.priceKrw, 79890);
    assert.equal(item.priceUsd, 60);
    assert.equal(item.fetchedAt, time);
    assert.equal(item.priceEvidenceUrl, shillaDetail(product.id).url);
    assert.equal(hasPublicPriceEvidence(product.id, "shilla", item), true);
    for (const changed of [
      html.replace(ref, "WRONG"), html.replace(sku, "OTHER"), html.replace(brand, "OTHER"),
      html.replace(title, title + " 리필"), html.replace(title, title + " 세트"),
      html.replace(product.volume, "30ml"), html.replace("79,890", "0"),
      html.replace("$60", "로그인 후 $60"), html.replace("$60", "$60 $50"),
      html.replace('class="dollar"', 'hidden class="dollar"'), html + html,
      html.replace('<span class="local">', '회원가<span class="local">'),
    ]) assert.equal(readShillaDetail(changed, product, time), null, ref);
    assert.equal(readShillaDetail(html, { ...product, id: "p9", volume: "75ml" }, time), null);
    assert.equal(readShillaDetail(html.replace("오 드 뚜왈렛", "오 드 퍼퓸"), { ...product, id: "p116" }, time), null);
  }
});

test("a 50ml EDT cannot appear as 100ml, EDP, or a 75ml observation", () => {
  const item = readShillaDetail(fixture(examples[1]), examples[1][0], time);
  for (const id of ["p9", "p116", "p118"]) {
    const product = { id, brand: "Diptyque", volume: id === "p118" ? "100ml" : "75ml" };
    assert.equal(isVerifiedProductOffer(product, { ...item, title: item.title.replace("50ml", product.volume) }), false);
  }
  assert.equal(readShillaDetail(fixture(examples[1]).replace("뚜왈렛", "퍼퓸"), examples[1][0], time), null);
});

test("Kiehl's references stay retailer-specific and an access error never advances the observation date", () => {
  const item = readShillaDetail(fixture(examples[0]), cream, time);
  const detail = shinsegaeDetail(cream.id);
  for (const wrong of [{ manufacturerRef: detail.ref }, { id: "shilla-other" }, { priceEvidenceUrl: detail.url }]) {
    assert.equal(filterVerifiedSnapshot(cream, { sources: { shilla: { items: [{ ...item, ...wrong }] } } }).sources.shilla.items.length, 0);
  }
  const previous = { sources: { shilla: { status: "ok", fetchedAt: time, items: [item] } } };
  const failed = error => mergeSnapshotAfterFailure(previous, { productId: cream.id, sources: { shilla: {
    status: "error", items: [], error, searchUrl: item.url, fetchedAt: "2026-12-19T01:00:00Z",
  } } }).sources.shilla;
  assert.equal(failed("HTTP 403").items[0].fetchedAt, time);
  assert.equal(failed("HTTP 404").items.length, 0);
  assert.equal(failed("product_match_failed").items.length, 0);
});

test("Citizen model references never turn into volume or a generic series price", () => {
  const row = { brand: "시티즌", title: "CITIZEN NJ0150-81L", manufacturerRef: "NJ0150-81L" };
  assert.deepEqual(catalogSizes(normalizeCatalogText(row.title)), []);
  assert.deepEqual(catalogSizes(normalizeCatalogText("700ml 1L")), ["700ml", "1000ml"]);
  assert.equal(tsuyosaCandidate(row), true);
  for (const wrong of [{ brand: "Citizen X" }, { manufacturerRef: "NJ0150-81Z" }, { title: "NJ015" }]) {
    assert.equal(tsuyosaCandidate({ ...row, ...wrong }), false);
  }
  assert.equal(isVerifiedProductOffer({ id: "p52", brand: "Citizen", volume: "NJ015" }, row), false);
});
