import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { items, checked } = JSON.parse(readFileSync(new URL('../src/lib/japan-shopping-list.json', import.meta.url), 'utf8'));
const byId = new Map(items.map(item => [item.id, item]));

test('Japan shopping suggestions have unique storage keys, pack details and cited yen amounts', () => {
  assert.equal(byId.size, items.length);
  assert.equal(items.length, 16);
  assert.match(checked, /^\d{4}-\d{2}-\d{2}$/);
  for (const item of items) {
    assert.match(item.id, /^[a-z][a-z0-9-]*$/);
    assert.match(item.japanese, /[ぁ-ヿ一-龯]/u);
    assert.ok(item.pack && item.tip && item.name && item.category);
    assert.ok(Number.isSafeInteger(item.yen) && item.yen > 0);
    assert.equal(new URL(item.url).protocol, 'https:');
  }
});

test('per-recipient estimates and Tokyo Banana size comparison agree with the cited packs', () => {
  for (const [id, people] of [['jaga', 10], ['ishiya', 12]]) {
    const { yen, tip } = byId.get(id);
    assert.ok(tip.includes(Math.round(yen / people) + '엔'));
  }
  const eight = byId.get('banana');
  const fourPackYen = 691;
  assert.ok(eight.tip.includes((2 * fourPackYen - eight.yen) + '엔'));
});

test('Japan checklist photos each have a distinct image and a public source', () => {
  assert.equal(new Set(items.map(item => item.image)).size, items.length);
  for (const item of items) {
    assert.equal(new URL(item.image).protocol, 'https:', item.id);
    assert.equal(new URL(item.imageSource ?? item.url).protocol, 'https:', item.id);
  }
});
