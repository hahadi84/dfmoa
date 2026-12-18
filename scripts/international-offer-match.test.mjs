import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { load } from 'cheerio';
function readTs(file) { const sandbox = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, sandbox); return sandbox.exports; }
import { isVerifiedProductOffer as matches } from '../src/lib/product-offer-validation.mjs';
import { observationState } from '../src/lib/observation-policy.mjs';
const { products } = readTs('src/lib/site-data.ts');
test('exact volume and identity are required; cheaper wrong products and bundles are rejected', () => {
 const item = title => ({ title, priceKrw: 10000 });
 assert.equal(matches({ id:'p1',volume:'50ml' },item('AVENTUS 50ml')),true);
 assert.equal(matches({ id:'p1',volume:'50ml' },item('AVENTUS 150ml')),false);
 assert.equal(matches({ id:'p1',volume:'50ml' },item('AVENTUS 50ml DUO')),false);
 assert.equal(matches({ id:'p3',volume:'90ml' },item('윤조에센스 90ML*2')),false);
 assert.equal(matches({ id:'p3',volume:'90ml' },item('윤조에센스 90ml')),true);
 assert.equal(matches({ id:'p1',volume:'50ml' },item('OTHER FRAGRANCE 50ml')),false);
 assert.equal(matches({ id:'p1',volume:'50ml' },item('AVENTUS')),false);
});
test('launch snapshots preserve product identity and report collection failures instead of requiring fabricated prices', () => {
 const { internationalProductIds: ids } = readTs('src/lib/international.ts');
 assert.equal(ids.length, 38);
 assert.equal(new Set(ids).size, ids.length);
 for (const id of ['p9', 'p116', 'p20', 'p25', 'p26', 'p29']) assert.ok(ids.includes(id));
 for (const id of ids) {
   const product = products.find(product => product.id === id);
   const snapshot = JSON.parse(fs.readFileSync(`data/prices/${id}.json`,'utf8'));
   const offers = Object.values(snapshot.sources).flatMap(source => source.items).filter(item => matches(product,item));
   assert.equal(snapshot.productId, id);
   assert.equal(snapshot.productSlug, product.slug);
   if (!offers.length) {
     assert.ok(Object.values(snapshot.sources).every(source => source.status && source.searchUrl), `${id} must retain source status and official lookup`);
   }
 }
});

test('exported English pages with no verified offers explain that prices are unconfirmed', () => {
 const { internationalProductIds: ids } = readTs('src/lib/international.ts');
 for (const id of ids) {
   const product = products.find(product => product.id === id);
   const snapshot = JSON.parse(fs.readFileSync(`data/prices/${id}.json`, 'utf8'));
   const offers = Object.values(snapshot.sources).flatMap(source => source.items).filter(item => matches(product,item));
   if (!offers.length) {
     const html = fs.readFileSync(`out/en/product/${product.slug}.html`, 'utf8');
     if (['p25', 'p26', 'p29'].includes(id)) {
       const $ = load(html);
       assert.equal($('#purchase-comparison a[href$="#page=8"]').length, 1);
       // Reviewed Lotte prices can expire between daily builds, independently of the catalogue.
       const reviewed = id === 'p29' ? readTs('src/lib/whisky-comparison-sources.ts').royalSaluteLotte
         : id === 'p25' ? JSON.parse(fs.readFileSync('data/reviewed-product-prices.json', 'utf8')).p25
           .filter(row => row.store === 'lotte' && row.retailerProductId === '20000842405')
           .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0] : undefined;
       const exportedAt = fs.statSync(`out/en/product/${product.slug}.html`).mtimeMs;
       const row = $('#purchase-comparison tr:has(a[href*="lottedfs.com"])');
       const unconfirmed = $('#purchase-comparison').text().includes('No comparable online price was verified');
       if (reviewed && observationState(reviewed.checkedAt, exportedAt) === 'recent') {
         assert.equal(row.find('time').attr('datetime'), reviewed.checkedAt, id);
         assert.equal(unconfirmed, false, id);
       } else {
         assert.equal(row.length, 0, id);
         assert.equal(unconfirmed, true, id);
       }
     } else {
       assert.ok(html.includes('No price has been confirmed. Use the official websites below.'), product.slug);
     }
     assert.ok(!html.includes('&quot;@type&quot;:&quot;Offer&quot;'));
     assert.ok(!html.includes('"@type":"Offer"'));
   }
 }
});
