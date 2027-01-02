import test from 'node:test';
import assert from 'node:assert/strict';
import { koreanWeekStart, allowWeeklyBuild } from './weekly-release-policy.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claimWeeklyRelease } from './prepare-weekly-release.mjs';

test('November 16 shopping facts publication is date-bound, production-only and cannot repeat', () => {
  const input = { subject: 'release(requested-shopping-facts): 2026-11-16', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'chore(snapshot): previous [skip netlify]', now: new Date('2026-11-16T11:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  for (const override of [{now:new Date('2026-11-16T15:00:00Z')}, {context:'deploy-preview'}, {earlierReleaseThisWeek:true}, {previousSubject:input.subject}, {previousCommit:input.currentCommit}, {previousCommit:undefined}]) {
    assert.equal(allowWeeklyBuild({...input, ...override}), false);
  }
});

test('November 15 search analytics publication is date-bound, production-only and cannot repeat', () => {
  const input = { subject: 'release(requested-search-analytics): 2026-11-15', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'chore(snapshot): previous [skip netlify]', now: new Date('2026-11-15T11:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  for (const override of [{now:new Date('2026-11-15T15:00:00Z')}, {context:'deploy-preview'}, {earlierReleaseThisWeek:true}, {previousSubject:input.subject}, {previousCommit:input.currentCommit}, {previousCommit:undefined}]) {
    assert.equal(allowWeeklyBuild({...input, ...override}), false);
  }
});

test('release week follows Monday in Korea, including the UTC Sunday boundary', () => {
  assert.equal(koreanWeekStart(new Date('2026-11-01T14:59:59Z')), '2026-10-26');
  assert.equal(koreanWeekStart(new Date('2026-11-01T15:00:00Z')), '2026-11-02');
});
test('only an explicit current Monday production release may build', () => {
  const input = { subject: 'release(weekly): 2026-11-02', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'chore(snapshot): previous [skip netlify]', now: new Date('2026-11-02T00:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  for (const subject of ['chore(snapshot): data [skip netlify]', 'fix: categories', 'release(weekly): 2026-10-26'])
    assert.equal(allowWeeklyBuild({ ...input, subject }), false);
  assert.equal(allowWeeklyBuild({ ...input, context: 'deploy-preview' }), false);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-03T00:00:00Z') }), false);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-01T23:59:00Z') }), false);
  assert.equal(allowWeeklyBuild({ ...input, previousCommit: input.currentCommit }), false);
  assert.equal(allowWeeklyBuild({ ...input, previousCommit: undefined }), false);
  assert.equal(allowWeeklyBuild({ ...input, previousSubject: input.subject }), false);
  assert.equal(allowWeeklyBuild({ ...input, earlierReleaseThisWeek: true }), false);
});
test('two runs cannot claim the same weekly release; next week remains independent', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dfmoa-release-'));
  try {
    claimWeeklyRelease(folder, '2026-11-02');
    assert.throws(() => claimWeeklyRelease(folder, '2026-11-02'), { code: 'EEXIST' });
    claimWeeklyRelease(folder, '2026-11-09');
  } finally {
    for (const file of fs.readdirSync(folder)) fs.unlinkSync(path.join(folder, file));
    fs.rmdirSync(folder);
  }
});

test('explicit user-requested release is limited to October 29 KST and cannot repeat', () => {
  const input = { subject: 'release(requested): 2026-10-29', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'chore(snapshot): previous [skip netlify]', now: new Date('2026-10-29T01:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  for (const override of [
    { now: new Date('2026-10-28T14:59:59Z') },
    { now: new Date('2026-10-29T15:00:00Z') },
    { subject: 'release(requested): 2026-10-30' },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('separate benefits publication requires the specifically approved subject and same KST date',()=>{
  const input={subject:'release(requested-benefits): 2026-10-29',context:'production',currentCommit:'a'.repeat(40),previousCommit:'b'.repeat(40),previousSubject:'release(requested): 2026-10-29',now:new Date('2026-10-29T03:00:00Z')};
  assert.equal(allowWeeklyBuild(input),true);
  for(const override of [{earlierReleaseThisWeek:true},{previousSubject:input.subject},{now:new Date('2026-10-29T15:00:00Z')},{context:'deploy-preview'},{subject:'release(requested-benefits): 2026-10-30'}])assert.equal(allowWeeklyBuild({...input,...override}),false);
});

test('all-page airport release requires the approved date, subject and production context', () => {
  const input = { subject: 'release(requested-airport-all): 2026-11-02', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-search-ad): 2026-11-01', now: new Date('2026-11-01T17:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-02T17:00:00Z') }), false);
  assert.equal(allowWeeklyBuild({ ...input, context: 'deploy-preview' }), false);
  assert.equal(allowWeeklyBuild({ ...input, earlierReleaseThisWeek: true }), false);
});

test('naver verification release is date, context and duplicate restricted', () => {
 const input={subject:'release(requested-naver-verification): 2026-11-07',context:'production',currentCommit:'a'.repeat(40),previousCommit:'b'.repeat(40),previousSubject:'previous',now:new Date('2026-11-07T00:00:00Z')};
 assert.equal(allowWeeklyBuild(input),true);
 for (const patch of [{context:'deploy-preview'},{now:new Date('2026-11-08T00:00:00Z')},{earlierReleaseThisWeek:true},{previousCommit:input.currentCommit},{previousSubject:input.subject}]) assert.equal(allowWeeklyBuild({...input,...patch}),false);
});


test('security release requires the approved November 12 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-security): 2026-11-12', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-brand-directory): 2026-11-11', now: new Date('2026-11-11T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-12T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-11T14:59:59Z') },
    { now: new Date('2026-11-12T15:00:00Z') },
    { subject: 'release(requested-security): 2026-11-13' },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});


test('collection release requires the approved November 13 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-collection): 2026-11-13', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-security): 2026-11-12', now: new Date('2026-11-12T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-13T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-12T14:59:59Z') },
    { now: new Date('2026-11-13T15:00:00Z') },
    { subject: 'release(requested-collection): 2026-11-14' },
    { subject: 'chore(snapshot): data [skip netlify]' },
    { subject: 'fix: ordinary change' },
    { subject: 'release(weekly): 2026-11-09' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { context: undefined },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousSubject: undefined },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { previousCommit: 'invalid' },
    { currentCommit: undefined },
    { currentCommit: 'invalid' },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});


test('shopping routing release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-shopping-routing): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('analytics receipt release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-analytics-receipt): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Japan travel release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-japan-travel): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Japan travel asset correction release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-japan-travel-assets-fix): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Guide layout release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-guide-layout): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Japan snippets release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-japan-snippets): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Yen products release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-yen-products): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Korea prices release requires the approved November 18 KST date and cannot repeat', () => {
  const input = { subject: 'release(requested-korea-prices): 2026-11-18', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-shopping-facts): 2026-11-16', now: new Date('2026-11-17T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({ ...input, now: new Date('2026-11-18T14:59:59Z') }), true);
  for (const override of [
    { now: new Date('2026-11-17T14:59:59Z') },
    { now: new Date('2026-11-18T15:00:00Z') },
    { subject: 'fix: ordinary change' },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
    { currentCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('Purchase information release is limited to November 23 KST and one production build', () => {
  const input = { subject: 'release(requested-purchase-info): 2026-11-23', context: 'production', currentCommit: 'a'.repeat(40), previousCommit: 'b'.repeat(40), previousSubject: 'release(requested-price-summary): 2026-11-22', now: new Date('2026-11-22T15:00:00Z') };
  assert.equal(allowWeeklyBuild(input), true);
  assert.equal(allowWeeklyBuild({...input, now:new Date('2026-11-23T14:59:59Z')}), true);
  for (const override of [{now:new Date('2026-11-22T14:59:59Z')},{now:new Date('2026-11-23T15:00:00Z')},{context:'deploy-preview'},{context:'branch-deploy'},{earlierReleaseThisWeek:true},{previousCommit:input.currentCommit},{previousSubject:input.subject},{previousCommit:undefined},{subject:'fix: ordinary change'}]) assert.equal(allowWeeklyBuild({...input,...override}),false);
});

test('December 6 product language, prices and ads release is one-day, production-only and nonrepeatable', () => {
  const input = {
    subject: 'release(requested-product-language-prices-ads): 2026-12-06',
    context: 'production',
    currentCommit: 'a'.repeat(40),
    previousCommit: 'b'.repeat(40),
    previousSubject: 'release(requested-search-volume): 2026-12-04',
    now: new Date('2026-12-06T04:30:00Z'),
  };
  assert.equal(allowWeeklyBuild(input), true);
  for (const override of [
    { now: new Date('2026-12-05T14:59:59Z') },
    { now: new Date('2026-12-06T15:00:00Z') },
    { context: 'deploy-preview' },
    { context: 'branch-deploy' },
    { earlierReleaseThisWeek: true },
    { previousSubject: input.subject },
    { previousCommit: input.currentCommit },
    { previousCommit: undefined },
  ]) assert.equal(allowWeeklyBuild({ ...input, ...override }), false);
});

test('two reviewed products may publish once on December 9 KST', () => {
  const release = {
    subject: 'release(requested-reviewed-product-prices): 2026-12-09',
    context: 'production',
    currentCommit: 'a'.repeat(40),
    previousCommit: 'b'.repeat(40),
    previousSubject: 'release(weekly): 2026-12-07',
    now: new Date('2026-12-08T15:00:00Z'),
  };
  assert.equal(allowWeeklyBuild(release), true);
  for (const override of [
    { now: new Date('2026-12-08T14:59:59Z') },
    { now: new Date('2026-12-09T15:00:00Z') },
    { context: 'deploy-preview' },
    { subject: 'chore(snapshot): refresh [skip netlify]' },
    { earlierReleaseThisWeek: true },
    { previousCommit: release.currentCommit },
    { previousSubject: release.subject },
  ]) assert.equal(allowWeeklyBuild({ ...release, ...override }), false);
});

for (const [subject, previousSubject] of [
  ['release(requested-estee-mobile-table): 2026-12-09', 'release(requested-reviewed-product-prices): 2026-12-09'],
  ['release(requested-royal-mobile-table): 2026-12-09', 'release(requested-estee-mobile-table): 2026-12-09'],
  ['release(requested-ballantines-mobile-table): 2026-12-10', 'release(requested-royal-mobile-table): 2026-12-09'],
  ['release(requested-international-whisky-creed): 2026-12-10', 'release(requested-ballantines-mobile-table): 2026-12-10'],
  ['release(requested-kiehls-doson): 2026-12-11', 'release(requested-international-whisky-creed): 2026-12-10'],
  ['release(requested-liquor-category): 2026-12-11', 'release(requested-kiehls-doson): 2026-12-11'],
  ['release(requested-shopping-layout): 2026-12-13', 'release(requested-liquor-category): 2026-12-11'],
  ['release(requested-international-shopping): 2026-12-13', 'release(requested-shopping-layout): 2026-12-13'],
  ['release(requested-shopping-revenue): 2026-12-15', 'release(weekly): 2026-12-14'],
  ['release(requested-product-comparisons): 2026-12-15', 'release(requested-shopping-revenue): 2026-12-15'],
  ['release(requested-comparison-guides): 2026-12-15', 'release(requested-product-comparisons): 2026-12-15'],
  ['release(requested-product-photos): 2026-12-15', 'release(requested-comparison-guides): 2026-12-15'],
  ['release(requested-saved-search-links): 2026-12-16', 'release(requested-product-photos): 2026-12-15'],
  ['release(requested-product-auto-ads): 2026-12-17', 'release(requested-saved-search-links): 2026-12-16'],
  ['release(requested-card-photos): 2026-12-18', 'release(requested-product-auto-ads): 2026-12-17'],
  ['release(requested-flight-deals): 2026-12-18', 'release(requested-card-photos): 2026-12-18'],
  ['release(requested-home-shelf): 2026-12-18', 'release(requested-flight-deals): 2026-12-18'],
  ['release(requested-category-catalog): 2026-12-18', 'release(requested-home-shelf): 2026-12-18'],
  ['release(requested-catalog-recovery): 2026-12-18', 'release(requested-category-catalog): 2026-12-18'],
  ['release(requested-benefit-period-photos): 2026-12-20', 'release(requested-catalog-recovery): 2026-12-18'],
  ['release(requested-japan-shopping-travel): 2026-12-20', 'release(requested-benefit-period-photos): 2026-12-20'],
  ['release(requested-search-model-photos): 2026-12-21', 'release(weekly): 2026-12-21'],
  ['release(requested-price-collection): 2026-12-22', 'release(requested-search-model-photos): 2026-12-21'],
  ['release(requested-search-alternatives): 2026-12-26', 'release(requested-price-collection): 2026-12-22'],
  ['release(requested-price-recovery): 2026-12-27', 'release(requested-search-alternatives): 2026-12-26'],
  ['release(requested-benefit-anchors): 2026-12-28', 'release(weekly): 2026-12-28'],
  ['release(requested-price-expansion): 2026-12-28', 'release(requested-benefit-anchors): 2026-12-28'],
  ['release(requested-search-detail): 2026-12-28', 'release(requested-price-expansion): 2026-12-28'],
  ['release(requested-multi-store): 2026-12-29', 'release(requested-search-detail): 2026-12-28'],
  ['release(requested-retailer-review): 2026-12-29', 'release(requested-multi-store): 2026-12-29'],
  ['release(requested-search-intent): 2026-12-29', 'release(requested-retailer-review): 2026-12-29'],
  ['release(requested-january-benefits): 2026-12-29', 'release(requested-search-intent): 2026-12-29'],
  ['release(requested-gimhae-guide): 2026-12-30', 'release(requested-january-benefits): 2026-12-29'],
  ['release(requested-search-catalog): 2026-12-30', 'release(requested-gimhae-guide): 2026-12-30'],
  ['release(requested-related-prices): 2026-12-30', 'release(requested-search-catalog): 2026-12-30'],
  ['release(requested-price-stability): 2026-12-30', 'release(requested-related-prices): 2026-12-30'],
  ['release(requested-shinsegae-compare): 2026-12-30', 'release(requested-price-stability): 2026-12-30'],
  ['release(requested-benefits-recovery): 2026-12-31', 'release(requested-shinsegae-compare): 2026-12-30'],
  ['release(requested-restore-five): 2027-01-01', 'release(requested-benefits-recovery): 2026-12-31'],
  ['release(requested-lazy-sunday): 2027-01-01', 'release(requested-restore-five): 2027-01-01'],
  ['release(requested-manual-compare): 2027-01-01', 'release(requested-lazy-sunday): 2027-01-01'],
  ['release(requested-price-updates): 2027-01-01', 'release(requested-manual-compare): 2027-01-01'],
  ['release(requested-buy-compare): 2027-01-01', 'release(requested-price-updates): 2027-01-01'],
  ['release(requested-search-guides): 2027-01-01', 'release(requested-buy-compare): 2027-01-01'],
  ['release(requested-deal-tools): 2027-01-01', 'release(requested-search-guides): 2027-01-01'],
    ['release(requested-price-expiry): 2027-01-02', 'release(requested-deal-tools): 2027-01-01'],
    ['release(requested-refresh-four): 2027-01-02', 'release(requested-price-expiry): 2027-01-02'],
]) {
  test(`${subject} can publish once on its requested Korean date`, () => {
    const dayStart = Date.parse(subject.slice(-10) + 'T00:00:00+09:00');
    const release = {
      subject, previousSubject, context: 'production',
      previousCommit: 'a'.repeat(40),
      currentCommit: 'b'.repeat(40),
      now: new Date(dayStart),
    };
    assert.equal(allowWeeklyBuild(release), true);
    for (const override of [
      { now: new Date(dayStart - 1) },
      { now: new Date(dayStart + 24 * 60 * 60 * 1000) },
      { context: 'deploy-preview' },
      { context: 'branch-deploy' },
      { earlierReleaseThisWeek: true },
      { previousCommit: release.currentCommit },
      { previousSubject: release.subject },
    ]) assert.equal(allowWeeklyBuild({ ...release, ...override }), false);
  });
}
