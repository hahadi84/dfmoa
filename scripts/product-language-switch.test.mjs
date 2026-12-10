import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from 'cheerio';

const origin = 'https://www.dfmoa.com';
const get = path => load(fs.readFileSync(`out${path === '/' ? '' : path}/index.html`, 'utf8'));

test('all translated product pages link to the same product in each language', () => {
  const sitemap = load(fs.readFileSync('out/sitemap.xml', 'utf8'), { xmlMode: true });
  const sitemapEntries = new Map(sitemap('url').toArray().map(entry => [
    new URL(sitemap(entry).children('loc').text()).pathname, sitemap(entry),
  ]));
  const productPaths = [...sitemapEntries.keys()]
    .filter(path => path.startsWith('/en/product/')).map(path => path.slice(3));
  assert.ok(productPaths.includes('/product/creed-aventus-50ml'));
  const locales = { ko: '', en: '/en', ja: '/ja', 'zh-Hans': '/zh' };
  for (const path of productPaths) {
    for (const [originLang, prefix] of Object.entries(locales)) {
      const $ = get(prefix + path);
      const alternates = sitemapEntries.get(prefix + path).children('[hreflang]');
      assert.equal(alternates.length, 4);
      for (const [targetLang, targetPrefix] of Object.entries(locales)) {
        const href = targetPrefix + path;
        assert.equal(alternates.filter(`[hreflang="${targetLang}"]`).attr('href'), origin + href);
        assert.equal($(`link[hreflang="${targetLang}"]`).attr('href'), origin + href);
        if (originLang === 'ko' && targetLang === 'ko') continue;
        const selector = `a[lang="${targetLang}"][href="${href}"]`;
        assert.equal($(`header ${selector}`).length, 1, `${prefix + path} → ${href}`);
        if (originLang !== 'ko') assert.equal($(`footer ${selector}`).length, 1);
      }
    }
  }
});

test('localized whisky prices and exact bottle names are discoverable in the exported HTML', () => {
  const bottles = [
    ['ballantines-21-700ml', ['Ballantine', 'バランタイン', '百龄坛'], '156,500'],
    ['johnnie-walker-blue-label-750ml', ['Johnnie Walker', 'ジョニーウォーカー', '尊尼获加'], '211,000'],
    ['royal-salute-21-700ml', ['Royal Salute', 'ローヤルサルート', '皇家礼炮'], '162,000'],
  ];
  for (const [index, locale] of ['en', 'ja', 'zh'].entries()) {
    const home = get('/' + locale);
    for (const [slug, names, cataloguePrice] of bottles) {
      const path = `/${locale}/product/${slug}`;
      const $ = get(path);
      assert.ok(home(`main a[href="${path}"]`).length > 0);
      assert.equal($('link[rel="canonical"]').attr('href'), origin + path);
      assert.equal($('html').attr('lang'), locale === 'zh' ? 'zh-Hans' : locale);
      assert.ok($('h1').text().includes(names[index]));
      assert.ok($('title').text().includes(names[index]));
      assert.ok($('meta[name="description"]').attr('content').includes(names[index]));
      assert.ok($('#purchase-comparison a[href^="https://"]').length > 0);
      const catalogueLink = $('#purchase-comparison a[href$="#page=8"]');
      assert.equal(catalogueLink.length, 1);
      assert.ok(catalogueLink.closest('tr').text().includes(cataloguePrice));
    }
  }
});

test('Korean-only product keeps language home fallback; foreign guide links are unchanged', () => {
  const $ = get('/product/yamazaki-12-700ml');
  for (const [lang, home] of [['en', '/en'], ['ja', '/ja'], ['zh-Hans', '/zh']]) {
    assert.equal($(`header a[lang="${lang}"]`).attr('href'), home);
  }
  const guide = get('/ja/guide/incheon-duty-free-pickup');
  assert.equal(guide('header a[lang="ko"]').attr('href'), '/');
  assert.equal(guide('header a[lang="en"]').attr('href'), '/en/guide/incheon-duty-free-pickup');
});
