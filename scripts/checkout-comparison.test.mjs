import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { load } from "cheerio";
import { compareCheckoutAmounts, parseCheckoutAmount } from "../src/lib/checkout-comparison.mjs";

test("final totals accept plain, pasted and formatted won without treating empty input as free", () => {
  for (const text of ["180198", " 180,198 ", "₩180,198", "180,198원", "180198 원"]) {
    assert.equal(parseCheckoutAmount(text), 180198);
  }
  assert.equal(parseCheckoutAmount("  "), null);
  assert.equal(parseCheckoutAmount("9,999,999,999"), 9999999999);
  assert.equal(parseCheckoutAmount("1"), 1);
  for (const text of ["0", "-1", "+2", "005", "12.5", "20 000", "12,00", "1,000,", "12e3", "¥600", "$30", "15000원 할인", "10,000,000,000"]) {
    assert.ok(Number.isNaN(parseCheckoutAmount(text)), text);
  }
});

test("fewer than two totals or any invalid total clears the previous result", () => {
  for (const values of [["", ""], ["", "200", " "], ["100", "200", "1,20"]]) {
    assert.equal(compareCheckoutAmounts(values).result, null);
  }
  assert.deepEqual(compareCheckoutAmounts(["100", "200", "-1"]).invalid, [false, false, true]);
});

test("compare only supplied totals, with exact gaps for every other store", () => {
  const inputs = ["185,000", "172000", "179000", "", "195,000"];
  assert.deepEqual(compareCheckoutAmounts(inputs).result, {
    lowest: 172000, winners: [1], gaps: [{ index: 2, gap: 7000 }, { index: 0, gap: 13000 }, { index: 4, gap: 23000 }],
  });
  assert.equal(inputs[1], "172000");
  assert.deepEqual(compareCheckoutAmounts(["", "1", "", "", "9,999,999,999"]).result.gaps, [{ index: 4, gap: 9999999998 }]);
});

test("all equal, partial ties and the domestic shop as winner", () => {
  assert.deepEqual(compareCheckoutAmounts(["300", "", "300"]).result, { lowest: 300, winners: [0, 2], gaps: [] });
  assert.deepEqual(compareCheckoutAmounts(["", "100", "400", "100"]).result, {
    lowest: 100, winners: [1, 3], gaps: [{ index: 2, gap: 300 }],
  });
  assert.deepEqual(compareCheckoutAmounts(["100", "", "", "", "90"]).result.winners, [4]);
});

test("each product has an independent empty calculator, expanded when prices are missing", () => {
  for (const locale of ["", "/en", "/ja", "/zh"]) {
    const folder = "out" + locale + "/product/";
    const products = readdirSync(folder).filter(file => file.endsWith(".html"));
    assert.ok(products.length, folder);
    for (const product of products) checkCalculator(folder + product, locale);
  }
});

function checkCalculator(path, locale) {
  const $ = load(readFileSync(path, "utf8"));
  const section = $("#checkout-comparison[data-nosnippet]");
  assert.equal(section.length, 1, path);
  assert.equal(section.find("input").length, 5);
  if ($(locale ? ".intl-missing" : ".product-checkout-note").length) {
    assert.equal(section.find("#checkout-toggle").attr("aria-expanded"), "true", path);
    assert.equal($("#effective-price").length, 0, path);
  }
  assert.equal(section.find("form, [name], a, ins, script").length, 0);
  assert.equal(section.closest("#public-prices, #price-history, #effective-price").length, 0);
  section.find("input").each((_, element) => {
    const field = $(element);
    assert.equal(field.attr("inputmode"), "numeric");
    assert.equal(field.attr("autocomplete"), "off");
    assert.equal(field.val(), "");
    assert.equal(section.find('label[for="' + field.attr("id") + '"]').length, 1);
  });
  assert.doesNotMatch($("main").text(), /공개가가 없어 계산을 시작할 수 없습니다/);
}
