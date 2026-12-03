import { directoryBrands, brandNameKey } from "./brand-directory";
import { products, type Product } from "./site-data";

export type SearchAlias = {
  canonical: string;
  aliases: string[];
  targetType: "product" | "brand" | "category";
  targetId: string;
};

export const manualAliases: SearchAlias[] = [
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

export function normalizeCatalogText(text: string) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/\p{Script=Latin}/gu, letter => letter.normalize("NFD").replace(/\p{M}/gu, ""))
    .replace(/(\d)\s*(?:밀리리터|미리리터|미리|밀리|ml)(?![a-z])/gu, "$1ml")
    .replace(/(\d)\s*년산/gu, "$1년")
    .replace(/(\d)\s*그램/gu, "$1g")
    .replace(/(?<=\d)\.(?=\d)/g, "∙")
    .replace(/[^\p{L}\p{N}∙+×]+/gu, " ").trim();
}

function keysFor(text: string) {
  const words = normalizeCatalogText(text).split(/\s+/);
  return [words.join(""), words.sort().join("|")];
}

// These catalog keywords describe a type, colour or style shared by multiple products.
const discoveryTerms = new Set([
  "핸드밤", "수분크림", "세럼", "에센스", "크렘", "선글라스", "아이웨어", "편광",
  "블루", "black", "우드", "위스키", "일본위스키", "코냑", "tequila", "original",
  "오드뚜왈렛", "xo",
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
  const names = [
    product.query, product.displayName, product.name,
    [product.brand, product.name, product.volume].join(" "),
    ...product.searchTerms, ...(product.aliases ?? []),
    ...manualAliases.filter(alias => alias.targetId === product.slug)
      .flatMap(alias => [alias.canonical, ...alias.aliases]),
  ];
  for (const name of names) {
    const key = keysFor(name)[0];
    if (!key || discoveryTerms.has(key) || /^\d+(?:년|yo)?$/.test(key) || brandKeys.has(key) || (measured && key === volume)) continue;
    indexName(name, product);
    if (measured && !key.includes(volume)) {
      indexName(name + " " + volume, product);
      indexName(volume + " " + name, product);
      for (const brand of brands) indexName(brand + " " + name + " " + volume, product);
    }
  }
}

export function findKnownProduct(query: string) {
  for (const key of keysFor(query)) {
    if (lookup.has(key)) return lookup.get(key) ?? undefined;
  }
}
