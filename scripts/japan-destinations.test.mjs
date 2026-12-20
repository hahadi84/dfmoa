import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';

const source = readFileSync('src/lib/japan-destinations.ts', 'utf8');
const guide = {};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: guide, URLSearchParams });

test('each city has its own anchor, a half-day alternative and an official source', () => {
  assert.equal(guide.destinations.length, 6);
  assert.equal(new Set(guide.destinations.map(city => city.slug)).size, 6);
  for (const city of guide.destinations) {
    assert.ok(city.short && city.gift && city.sources.length);
    for (const [, url] of city.sources) assert.equal(new URL(url).protocol, 'https:');
  }
});

test('city walking directions keep all three Japanese stops in the displayed order', () => {
  for (const city of guide.destinations) {
    const url = new URL(guide.walkingDirections(city));
    assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
    assert.equal(url.searchParams.get('travelmode'), 'walking');
    assert.equal(url.searchParams.get('api'), '1');
    const places = ['origin', 'waypoints', 'destination'].map(key => url.searchParams.get(key));
    assert.equal(new Set(places).size, 3);
    assert.equal(city.stops.length, 3);
    city.stops.forEach(([, name], i) => assert.equal(places[i], city.location + ' ' + name));
  }
});
