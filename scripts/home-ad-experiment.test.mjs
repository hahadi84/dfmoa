import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { adChannelForPath } from "../src/lib/adsense-policy.mjs";

const source = fs.readFileSync("src/lib/home-ad-experiment.ts", "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {};
vm.runInNewContext(compiled, { exports });
const boot = exports.homeAdExperimentBootstrap("G-TEST");

function load({ byte = 0, storage = new Map(), desktop = true, path = "/", host = "www.dfmoa.com", userAgent = "Chrome", blocked = false } = {}) {
  const events = [], dataset = {};
  const context = {
    window: { gtag: (type, name) => events.push(name) },
    document: { documentElement: { dataset }, addEventListener() {} },
    matchMedia: () => ({ matches: desktop }), navigator: { userAgent },
    crypto: { getRandomValues: bytes => { bytes[0] = byte; return bytes; } },
    localStorage: { getItem: k => storage.get(k), setItem: (k,v) => { if (blocked) throw Error(); storage.set(k,v); } },
    location: new URL("https://" + host + path), URL
  };
  const run = () => vm.runInNewContext(boot, context);
  run();
  return { events, dataset, window: context.window, run };
}

test("both halves use their own home revenue channel and repeat visitors keep their assignment", () => {
  for (const [byte, height, channel] of [[0,"90","6493853511"],[127,"90","6493853511"],[128,"250","5180771847"],[255,"250","5180771847"]]) {
    const storage = new Map(), v = load({byte, storage});
    assert.equal(v.dataset.homeAdV1,height);
    assert.equal(adChannelForPath("/",height),channel);
    assert.equal(adChannelForPath("/product/example",height),undefined);
    v.run(); assert.deepEqual(v.events,["home_ad_v1_"+height+"_view"]);
    assert.equal(load({byte:255-byte,storage}).dataset.homeAdV1,height);
  }
});

test("mobile, other routes, previews and unavailable persistent storage never enter either group", () => {
  for (const options of [{desktop:false},{userAgent:"Android Mobile"},{path:"/en"},{path:"/search?q=test"},{host:"localhost"},{blocked:true}]) {
    const page=load(options);
    assert.deepEqual(page.events,[]); assert.equal(page.dataset.homeAdV1,undefined);
  }
  assert.equal(adChannelForPath("/"),"6494919170");
});

test("only a same-site product or nonempty search qualifies, once per home view", () => {
  for (const first of ["/product/sample", "/search?q=whisky"]) {
    const page = load(); const explore = page.window.__dfmoaHomeExplore;
    for (const href of ["/search", "/search?q=%20","/category/liquor","https://other.example/product/sample"]) explore(href);
    assert.equal(page.events.length,1);
    explore(first); explore("/product/another"); explore("/search?q=another");
    assert.deepEqual(page.events,["home_ad_v1_90_view","home_ad_v1_90_explore"]);
  }
});
