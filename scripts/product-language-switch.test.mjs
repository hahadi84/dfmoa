import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from 'cheerio';

const origin = 'https://www.dfmoa.com';
const get = path => load(fs.readFileSync(`out${path === '/' ? '' : path}/index.html`, 'utf8'));

test('all translated product pages link to the same product in each language', () => {
  const sitemap = load(fs.readFileSync('out/sitemap.xml', 'utf8'), { xmlMode: true });
  const productPaths = sitemap('loc').toArray().map(element => new URL(sitemap(element).text()).pathname)
    .filter(path => path.startsWith('/en/product/')).map(path => path.slice(3));
  assert.ok(productPaths.includes('/product/creed-aventus-50ml'));
  const locales = { ko: '', en: '/en', ja: '/ja', 'zh-Hans': '/zh' };
  for (const path of productPaths) {
    for (const [originLang, prefix] of Object.entries(locales)) {
      const $ = get(prefix + path);
      for (const [targetLang, targetPrefix] of Object.entries(locales)) {
        if (originLang === 'ko' && targetLang === 'ko') continue;
        const href = targetPrefix + path;
        const selector = `a[lang="${targetLang}"][href="${href}"]`;
        assert.equal($(`header ${selector}`).length, 1, `${prefix + path} → ${href}`);
        if (originLang !== 'ko') assert.equal($(`footer ${selector}`).length, 1);
        assert.equal($(`link[hreflang="${targetLang}"]`).attr('href'), origin + href);
      }
    }
  }
});

test('Korean-only product keeps language home fallback; foreign guide links are unchanged', () => {
  const $ = get('/product/ballantines-21-700ml');
  for (const [lang, home] of [['en', '/en'], ['ja', '/ja'], ['zh-Hans', '/zh']]) {
    assert.equal($(`header a[lang="${lang}"]`).attr('href'), home);
  }
  const guide = get('/ja/guide/incheon-duty-free-pickup');
  assert.equal(guide('header a[lang="ko"]').attr('href'), '/');
  assert.equal(guide('header a[lang="en"]').attr('href'), '/en/guide/incheon-duty-free-pickup');
});
