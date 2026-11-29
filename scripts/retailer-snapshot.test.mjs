import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerCollector } from "./retailer-snapshot.mjs";
import { filterVerifiedSnapshot } from "../src/lib/product-offer-validation.mjs";

const product = { id: "p25", query: "발렌타인 21년 700ml", brand: "발렌타인", volume: "700ml" };

test("robots denial, challenged request and exact-size retail result stay distinct", async () => {
  const searches = [];
  const collect = createRetailerCollector(async url => {
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\n" + (url.includes("lotte") ? "Disallow: /" : "Allow: /"));
    searches.push(url);
    if (url.includes("ssgdfs")) return new Response("", { status: 406 });
    return new Response(["발렌타인 21년 700ml", "발렌타인 21년 500ml", "발렌타인 글렌버기 21년 700ml"].map((title, index) =>
      '<div class="prd_tit2" data-gooscd="' + index + '" data-goosnm="' + title + '" data-brannm="발렌타인"><a href="/product/' + index + '"></a><i class="sale">$90</i><i class="won">120,000원</i></div>').join(""));
  });
  const [lotte, ssg, hyundai] = await collect(product);
  assert.equal(searches.length, 2);
  assert.equal(lotte.queryAttempted, false);
  assert.equal(ssg.queryAttempted, true);
  assert.equal(ssg.httpStatus, 406);
  const { items } = filterVerifiedSnapshot(product, { sources: { hyundai } }).sources.hyundai;
  assert.deepEqual(items.map(item => [item.title, item.priceUsd, item.priceKrw]), [[product.query, 90, 120000]]);
});

test("an allowed search with no matching price records an actual attempt", async () => {
  const collect = createRetailerCollector(async url => new Response(url.endsWith("/robots.txt") ? "User-agent: *\nAllow: /" : "<main></main>"));
  for (const source of await collect(product)) {
    assert.equal(source.queryAttempted, true);
    assert.equal(source.error, "product_match_failed");
    assert.deepEqual(source.items, []);
  }
});
