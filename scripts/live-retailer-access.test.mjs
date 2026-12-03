import test from "node:test";
import assert from "node:assert/strict";
import { createRetailerAccessCheck } from "../src/lib/retailer-access.mjs";
import { readShillaSearchPage } from "../src/lib/shilla-search-page.mjs";

test("both Shilla guest page formats provide the settings for a search", () => {
  const rate = '<input value="1,324.7" type="hidden" id="exchangeRate">';
  for (const html of [
    '<input value="guest-form" name="CSRFToken">',
    "<script>ACC.config.CSRFToken = 'guest-form';</script>",
  ]) {
    assert.deepEqual(readShillaSearchPage(html + rate), { csrfToken: "guest-form", exchangeRate: 1324.7 });
  }
  assert.equal(readShillaSearchPage(rate).csrfToken, undefined);
  assert.equal(readShillaSearchPage("<main></main>").exchangeRate, undefined);
});

test("concurrent searches share policy lookup and check the actual DFMOA agent and path", async () => {
  let reads = 0;
  const check = createRetailerAccessCheck(async (url, options) => {
    reads++;
    assert.equal(url, "https://retailer.example/robots.txt");
    assert.match(options.headers["user-agent"], /^DFMOA\//);
    return new Response("User-agent: Googlebot\nAllow: /\n\nUser-agent: *\nDisallow: /search\nAllow: /public");
  });
  await Promise.all([
    assert.rejects(check("https://retailer.example/search?q=one"), /robots_or_terms_restricted/),
    assert.rejects(check("https://retailer.example/search?q=two"), /robots_or_terms_restricted/),
    check("https://retailer.example/public"),
  ]);
  assert.equal(reads, 1);
});

test("a failed policy request is retried on the next lookup", async () => {
  let reads = 0;
  const check = createRetailerAccessCheck(async () => ++reads === 1
    ? new Response("", { status: 503 })
    : new Response("User-agent: *\nAllow: /"));
  await assert.rejects(check("https://retailer.example/search"), /robots_unavailable/);
  await check("https://retailer.example/search");
  assert.equal(reads, 2);
});

test("a busy retailer with a long crawl delay does not queue another live request", async () => {
  const check = createRetailerAccessCheck(async () => new Response("User-agent: *\nAllow: /\nCrawl-delay: 30"));
  await check("https://retailer.example/search?q=one");
  await assert.rejects(check("https://retailer.example/search?q=two"), /retailer_rate_limit/);
});
