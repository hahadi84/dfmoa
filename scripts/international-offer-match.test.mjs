import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { load } from 'cheerio';
function readTs(file) { const sandbox = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, sandbox); return sandbox.exports; }
import { isVerifiedProductOffer as matches, preparePriceSnapshot } from '../src/lib/product-offer-validation.mjs';
import { COMPARISON_WINDOW_MS, observationState } from '../src/lib/observation-policy.mjs';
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

// A failed scheduled lookup may coexist with a separately verified guest offer.
// Compare the export to the dated inputs, never to a price read back from the page.
function expectedPrices(product, snapshot, now, checks) {
 const { sources } = preparePriceSnapshot(product, snapshot, now, checks);
 const rows = Object.entries(sources).flatMap(([store, source]) => {
   if (source.status !== 'ok' && !(source.status === 'error' && source.lastCheckedAt)) return [];
   return source.items.map(item => ({ store, krw: item.priceKrw,
     at: item.fetchedAt ?? (source.status === 'ok' ? source.fetchedAt : undefined) }));
 }).filter(row => row.krw > 0 && observationState(row.at, now) === 'recent');
 const newest = Math.max(...rows.map(row => Date.parse(row.at)));
 return rows.filter(row => newest - Date.parse(row.at) <= COMPARISON_WINDOW_MS);
}

test('approved English prices expire and a newer sold-out check suppresses the earlier price', () => {
 const product = products.find(p => p.id === 'p15');
 const raw = { productId: product.id, productSlug: product.slug, sources: {} };
 const checked = JSON.parse(fs.readFileSync('data/official-store-checks.json', 'utf8'))
   .find(row => row.productId === product.id && row.store === 'shilla' && !row.soldOut);
 const now = Date.parse(checked.checkedAt);
 const read = (hours, checks) => expectedPrices(product, raw, now + hours * 3600000, checks);
 assert.deepEqual(read(0, []), []);
 assert.deepEqual(read(72, [checked]), [{ store: 'shilla', at: checked.checkedAt, krw: checked.priceKrw }]);
 assert.deepEqual(read(73, [checked]), []);
 assert.deepEqual(read(2, [checked, { ...checked, checkedAt: new Date(now + 3600000).toISOString(), soldOut: true }]), []);
 assert.deepEqual(read(1, [{ ...checked, manufacturerRef: 'wrong' }]), []);
});

test('English exports show verified shop prices and timestamps or an explicit unconfirmed notice', () => {
 const { internationalProductIds: ids, englishStores } = readTs('src/lib/international.ts');
 for (const id of ids) {
   const product = products.find(product => product.id === id);
   const snapshot = JSON.parse(fs.readFileSync('data/prices/' + id + '.json', 'utf8'));
   const file = 'out/en/product/' + product.slug + '.html';
   const html = fs.readFileSync(file, 'utf8');
   const $ = load(html);
   // The rendering time precedes the static export copy, possibly across an expiry.
   const built = Number(html.match(/buildTimestamp\\?":(\d{13})/)?.[1] ?? fs.statSync(file).mtimeMs);
   const offers = expectedPrices(product, snapshot, built);
   const panel = $('#public-prices');
   const cards = panel.find('.source-price-card[data-priced="true"]');
   assert.equal(panel.length, 1, id);
   assert.equal(cards.length, new Set(offers.map(o => o.store)).size, id);
   assert.equal(panel.text().includes('No price has been confirmed. Use the official websites below.'), !offers.length, id);
   for (const store of new Set(offers.map(o => o.store))) {
     const card = cards.filter((_, el) => $(el).find('h3').text() === englishStores[store].name);
     assert.equal(card.length, 1, id + ' ' + store);
     const at = card.find('time').attr('datetime');
     const price = card.find('.source-price-value strong').text();
     assert.ok(offers.some(o => o.store === store && o.at === at &&
       price === '₩' + o.krw.toLocaleString('en-US')), product.slug + ' ' + store);
   }
   if (['p25', 'p26', 'p29'].includes(id)) {
     assert.equal($('#purchase-comparison a[href$="#page=8"]').length, 1);
     const reviewed = id === 'p29' ? readTs('src/lib/whisky-comparison-sources.ts').royalSaluteLotte
       : id === 'p25' ? JSON.parse(fs.readFileSync('data/reviewed-product-prices.json', 'utf8')).p25
         .filter(row => row.store === 'lotte' && row.retailerProductId === '20000842405')
         .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0] : undefined;
     const lotte = offers.find(o => o.store === 'lotte')?.at ??
       (reviewed && observationState(reviewed.checkedAt, built) === 'recent' ? reviewed.checkedAt : undefined);
     const row = $('#purchase-comparison tr:has(a[href*="lottedfs.com"])');
     assert.equal(row.length, lotte ? 1 : 0, id);
     assert.equal(row.find('time').attr('datetime'), lotte, id);
     assert.equal($('#purchase-comparison').text().includes('No comparable online price was verified'),
       !offers.length && !lotte, id);
   }
   assert.ok(!html.includes('&quot;@type&quot;:&quot;Offer&quot;'), id);
   assert.ok(!html.includes('"@type":"Offer"'), id);
 }
});
