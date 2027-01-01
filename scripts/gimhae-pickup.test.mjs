import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { load } from "cheerio";

const suffix = "/guide/gimhae-duty-free-pickup";
const site = "https://www.dfmoa.com";
const page = lang => load(readFileSync(`out/${lang}${suffix}/index.html`, "utf8"));

test("the Japanese guide keeps counter hours separate from recommended arrival and order cutoff", () => {
  const $ = page("ja");
  const shilla = $('article section[aria-label="新羅免税店"]');
  const lotte = $('article section[aria-label="ロッテ免税店"]');
  assert.equal($("h1").length, 1);
  assert.match($("h1").text(), /金海空港の免税品受け取り/);
  assert.match($("article").text(), /国際線ターミナル2階/);
  assert.match(shilla.text(), /出国審査.*右手/);
  assert.match(shilla.text(), /目安.*1〜2時間前/);
  assert.doesNotMatch(shilla.text(), /22:00|12・13番/);
  assert.match(lotte.text(), /12・13番ゲート/);
  assert.match(lotte.text(), /6:00〜22:00.*運航状況/);
  assert.equal(shilla.find('a[href^="tel:"]').attr("href"), "tel:+82519419356");
  assert.equal(lotte.find('a[href^="tel:"]').attr("href"), "tel:+82519416356");
  assert.match($("article").text(), /午前10時発.*釜山店.*前日18:30.*統合物流センター.*前日20:00/);
  assert.match($('article [lang="ko"]').text(), /인도장/);
  // The no-JS URL must work on both devices, whose numbered menus have different meanings.
  assert.equal(lotte.find('a[href^="https:"]').attr("href"), "https://jpn.lps.lottedfs.com/kr/customer/csSubMain");
  assert.equal(shilla.find('a[href^="https:"]').attr("href"), "https://www.shilladfs.com/comm/kr/ja/shoppingGuideStep3");
  assert.equal($('article a[href="/ja#traveler-products"]').length, 1);
});

test("Gimhae guides retain their three language alternates, sitemap entries and own canonicals", () => {
  const sitemap = load(readFileSync("out/sitemap.xml", "utf8"), { xml: true });
  const locales = { ja: "ja", en: "en", "zh-Hans": "zh" };
  for (const lang of Object.values(locales)) {
    const $ = page(lang);
    const url = site + "/" + lang + suffix;
    assert.equal($('link[rel="canonical"]').attr("href"), url);
    assert.equal($('meta[property="og:url"]').attr("content"), url);
    for (const [locale, path] of Object.entries(locales)) {
      assert.equal($(`link[hreflang="${locale}"]`).attr("href"), site + "/" + path + suffix);
    }
    const entry = sitemap("url").filter((_, el) => sitemap(el).find("loc").text() === url);
    assert.equal(entry.length, 1);
    if (lang === "ja") {
      const date = $("article time").attr("datetime");
      assert.equal(date, "2026-12-29");
      const updated = $("#guide-updated").attr("datetime");
      assert.equal(updated, "2027-01-01");
      assert.equal(Date.parse(entry.find("lastmod").text()), Date.parse(updated + "T00:00:00+09:00"));
    } else {
      assert.equal($("article table tbody tr").length, 2);
      assert.equal($('article a[href^="tel:"]').length, 0);
    }
  }
});
