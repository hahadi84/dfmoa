import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "cheerio";
import { gimhaeTimes } from "../src/lib/gimhae-time.mjs";

const page = file => load(readFileSync("out/" + file + ".html", "utf8"));

test("Gimhae uses scheduled local time, handles the previous day and checks indicative hours", () => {
  for (const invalid of ["", "12", "24:00", "10:60", "9:15", "12:30:10"]) assert.equal(gimhaeTimes(invalid), null);
  for (const [input, start, end, previousStart, previousEnd, check] of [
    ["10:00", "08:00", "09:00", false, false, false],
    ["00:30", "22:30", "23:30", true, true, true],
    ["01:25", "23:25", "00:25", true, false, true],
    ["02:00", "00:00", "01:00", false, false, true],
    ["07:00", "05:00", "06:00", false, false, true],
    ["07:01", "05:01", "06:01", false, false, false],
    ["22:59", "20:59", "21:59", false, false, false],
    ["23:00", "21:00", "22:00", false, false, true],
    ["23:55", "21:55", "22:55", false, false, true],
  ]) {
    const value = gimhaeTimes(input);
    assert.deepEqual(value.start, { clock: start, previous: previousStart });
    assert.deepEqual(value.end, { clock: end, previous: previousEnd });
    assert.equal(value.checkLotte, check);
  }
  assert.equal(gimhaeTimes("07:01").early, true);
  assert.equal(gimhaeTimes("08:00").early, false);
});

test("Korean serum composition is independent of the public price table and checkout inputs", () => {
  const slug = "product/estee-lauder-anr-100ml";
  const $ = page(slug);
  assert.match($("title").text(), /100ml.*단품·듀오/);
  assert.equal($("#serum-guide").length, 1);
  const links = $("#serum-guide a").toArray().map(a => $(a).attr("href"));
  assert.deepEqual(links, ["20000729161", "20000729163"].map(id => "https://kor.lottedfs.com/kr/product/productDetail?prdNo=" + id));
  assert.match($("#serum-guide").text(), /단품.*100ml × 1병.*듀오.*100ml × 2병.*200ml/s);
  assert.equal($("#public-prices a[href*='20000729163'], #checkout-comparison a, #serum-guide ins").length, 0);
  assert.equal($("#checkout-comparison input").length, 5);
  for (const locale of ["ja","en","zh"]) assert.equal(page(locale + "/" + slug)("#serum-guide").length, 0);
});

test("Gimhae pickup timing and contacts stay local to the two guides", () => {
  for (const [lang, name] of [["ko", "airport/pus"], ["ja", "ja/guide/gimhae-duty-free-pickup/index"]]) {
    const $ = page(name);
    assert.equal($("#gimhae-plan").attr("lang"), lang);
    assert.equal($("#gimhae-plan #departure").attr("type"), "time");
    assert.match($("#gimhae-plan [role=status]").text(), /08:00.*09:00.*09:00/);
    assert.equal($('#gimhae-plan [data-nosnippet]').length, 1);
    assert.equal($("#gimhae-plan ins, #gimhae-plan a").length, 0);
    assert.equal($('a[href="tel:+82519419356"], a[href="tel:+82519416356"]').length, 2);
    if (lang === "ko") {
      const ld = $('script[type="application/ld+json"]').toArray().flatMap(n => JSON.parse($(n).text()));
      const article = ld.find(n => n["@type"] === "Article");
      assert.match(article.datePublished, /^2026-04-19/);
      assert.match(article.dateModified, /^2027-01-01/);
    }
  }
  for (const name of ["airport/gmp", "airport/icn-t1", "airport/cju", "en/guide/gimhae-duty-free-pickup/index", "zh/guide/gimhae-duty-free-pickup/index"])
    assert.equal(page(name)("#gimhae-plan").length, 0);
});
