import { catalogKeywords, catalogOptions, catalogProductOptions, catalogSizes, matchesCatalogWords, compactCatalogText, normalizeCatalogQuery, normalizeCatalogText } from "./catalog-text.mjs";
import { directoryBrands, brandNameKey } from "./brand-directory";
import { getCategoryBySlug, products, type Product } from "./site-data";

export type SearchAlias = {
  canonical: string;
  aliases: string[];
  targetType: "product" | "brand" | "category";
  targetId: string;
};

export const manualAliases: SearchAlias[] = [
  {
    canonical: "키엘 울트라 훼이셜 크림 125ml",
    aliases: ["키엘 125ml"],
    targetType: "product",
    targetId: "kiehls-ultra-facial-cream-125ml",
  },
  {
    canonical: "크리드 어벤투스 50ml",
    aliases: ["크리드어벤투스", "creedaventus", "creed아벤투스50", "어벤투스50ml", "aventus50"],
    targetType: "product",
    targetId: "creed-aventus-50ml",
  },
  {
    canonical: "조말론 잉글리쉬 페어 100ml",
    aliases: [
      "jomaloneenglishpear",
      "조말론잉글리쉬페어",
      "englishpear100",
    ],
    targetType: "product",
    targetId: "jo-malone-english-pear-100ml",
  },
  {
    canonical: "설화수 윤조에센스 90ml",
    aliases: ["설화수윤조에센스", "sulwhasoofirstcare", "firstcare90", "윤조90"],
    targetType: "product",
    targetId: "sulwhasoo-first-care-serum-90ml",
  },
  {
    canonical: "히비키 하모니 700ml",
    aliases: ["히비키하모니", "hibikiharmony", "hibiki700"],
    targetType: "product",
    targetId: "hibiki-harmony-700ml",
  },
];

export { normalizeCatalogText } from "./catalog-text.mjs";

function keysFor(text: string) {
  const normalized = normalizeCatalogText(text);
  const keys = [compactCatalogText(normalized), normalized.split(" ").sort().join("|")];
  const sizes = catalogSizes(normalized);
  if (sizes.length === 1) {
    const name = normalized.replace(sizes[0], " ").trim();
    if (name) keys.push(`${sizes[0]}:${compactCatalogText(name)}`);
  }
  return keys;
}

// These catalog keywords describe a type, colour or style shared by multiple products.
const discoveryTerms = new Set([
  "핸드밤", "수분크림", "세럼", "에센스", "크렘", "선글라스", "아이웨어", "편광",
  "블루", "black", "우드", "위스키", "일본위스키", "코냑", "tequila", "original",
  "edt", "edp", "parfum", "extrait", "xo",
]);

const lookup = new Map<string, Product | null>();
function indexName(name: string, product: Product) {
  for (const key of keysFor(name)) {
    if (!key) continue;
    if (!lookup.has(key)) lookup.set(key, product);
    else if (lookup.get(key) !== product) lookup.set(key, null);
  }
}

for (const product of products) {
  const volume = normalizeCatalogText(product.volume);
  const measured = /^\d+(?:∙\d+)?(?:ml|g|정|개|매|캡슐)$/.test(volume);
  const directoryBrand = directoryBrands.find(entry => brandNameKey(entry.nameEn) === brandNameKey(product.brand));
  const brands = [product.brand, directoryBrand?.nameKo].filter((name): name is string => Boolean(name));
  const brandKeys = new Set(brands.flatMap(name => measured ? [keysFor(name)[0], keysFor(name + volume)[0]] : [keysFor(name)[0]]));
  const explicitAliases = manualAliases.filter(alias => alias.targetId === product.slug)
    .flatMap(alias => [alias.canonical, ...alias.aliases]);
  const names = [
    product.query, product.displayName, product.name,
    [product.brand, product.name, product.volume].join(" "),
    ...product.searchTerms, ...(product.aliases ?? []), ...explicitAliases,
  ];
  if (/^\d{5,}$/.test(product.query)) indexName(product.query, product);
  for (const name of names) {
    const key = keysFor(name)[0];
    if (!key || discoveryTerms.has(key) || /^\d+(?:년|yo)?$/.test(key) ||
        (brandKeys.has(key) && !explicitAliases.includes(name)) || (measured && key === volume)) continue;
    indexName(name, product);
    if (measured && !key.includes(volume)) {
      indexName(name + " " + volume, product);
      indexName(volume + " " + name, product);
      for (const brand of brands) indexName(brand + " " + name + " " + volume, product);
    }
  }
}

export function findKnownProduct(query: string) {
  for (const key of keysFor(normalizeCatalogQuery(query))) {
    if (lookup.has(key)) return lookup.get(key) ?? undefined;
  }
}

const productSearchIndex = products.map(product => ({
  product,
  names: catalogKeywords([product.displayName, product.query, product.name, ...(product.aliases ?? [])]),
  keywords: catalogKeywords([product.brand, product.displayName, product.name, product.query, product.volume,
    getCategoryBySlug(product.categorySlug)?.name ?? "", product.badge, ...product.tags,
    ...product.searchTerms, ...(product.aliases ?? [])]),
  options: catalogProductOptions(product),
}));

export function searchProducts(query: string) {
  const normalized = normalizeCatalogQuery(query);
  if (!normalized) return [];
  const key = compactCatalogText(normalized);
  const words = normalized.split(" ");
  const requested = catalogOptions(normalized);
  const exact = findKnownProduct(query);
  if (exact) return [{ product: exact, score: 12 }];

  return productSearchIndex.flatMap(({ product, names, keywords, options }) => {
    if (requested.some(option => !options.includes(option))) return [];
    let score = 0;
    if (names.includes(key)) score = 10;
    else if (keywords.includes(key)) score = 8;
    else if (names.some(name => name.includes(key))) score = 6;
    else if (matchesCatalogWords(words, keywords)) score = 4;
    return score ? [{ product, score }] : [];
  }).sort((a, b) => b.score - a.score);
}
