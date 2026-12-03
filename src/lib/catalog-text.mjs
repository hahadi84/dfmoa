// Keep the decimal exact when converting the units printed on retail bottles.
/** @param {string} text @returns {string} */
export function normalizeLiquidSizes(text) {
  const withCounts = text.replace(/(\d\s*(?:ml|cl|l|kg|g|리터|그램))\s*x(?=\s*\d)/gi, "$1×");
  return withCounts.replace(/(?<![\d.,∙])((?:[1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*(밀리리터|미리리터|미리|밀리|ml|cl|리터|l)(?![a-z])/gi,
    (_, value, unit) => {
      const [whole, fraction = ""] = value.replaceAll(",", "").split(".");
      const shift = /^(l|리터)$/i.test(unit) ? 3 : /^cl$/i.test(unit) ? 1 : 0;
      const digits = (whole + fraction.padEnd(shift, "0").slice(0, shift)).replace(/^0+(?=\d)/, "") || "0";
      const remaining = fraction.slice(shift).replace(/0+$/, "");
      return digits + (remaining ? "." + remaining : "") + "ml";
    });
}

export function normalizeCatalogText(text) {
  return normalizeLiquidSizes(text.normalize("NFKC").toLowerCase())
    .replace(/\p{Script=Latin}/gu, letter => letter.normalize("NFD").replace(/\p{M}/gu, ""))
    .replace(/(\d)\s*년산/gu, "$1년")
    .replace(/(\d)\s*그램/gu, "$1g")
    .replace(/(?<=\d)\.(?=\d)/g, "∙")
    .replace(/\*/g, "×")
    .replace(/[^\p{L}\p{N}∙+×]+/gu, " ").trim();
}

const shoppingWords = new Set(["면세점", "면세", "가격", "면세가격", "면세점가격", "면세가", "최저가", "가격비교", "비교"]);

export function normalizeCatalogQuery(text) {
  return normalizeCatalogText(text)
    .replace(/(?:면세점가격|면세가격|가격비교|최저가|면세가|가격)$/, "").trim()
    .split(" ").filter(word => !shoppingWords.has(word)).join(" ");
}

// Spaces inside brand and model names vary; two separate numbers must stay separate.
export function compactCatalogText(normalized) {
  return normalized.replace(/(\d) +(?=\d)/g, "$1~").replaceAll(" ", "");
}

export function catalogSizes(normalized) {
  return [...normalized.matchAll(/(?<![\d∙])\d+(?:∙\d+)?(?:ml|g)(?![a-z])/g)].map(match => match[0]);
}

export function catalogProductSizes(product) {
  // Some catalogue items store a retailer SKU in volume and the size in the title.
  const declared = catalogSizes(normalizeCatalogText(product.volume));
  if (declared.length) return declared;
  return catalogSizes(normalizeCatalogText(product.displayName + " " + product.name + " " + product.query));
}

export function catalogKeywords(names) {
  return [...new Set(names.map(name => compactCatalogText(normalizeCatalogText(name))).filter(Boolean))];
}

export function matchesCatalogWords(words, keys) {
  return words.every(word => keys.some(key => key.includes(word)));
}

function packCount(text) {
  const count = text.match(/(?:[×*]|\bx|(?<=ml)x)\s*(\d+)\b|\bpack\s+of\s+(\d+)\b|(\d+)\s*(?:개입|개|병|팩|bottles?\b|pack\b)/iu);
  if (count) return Number(count[1] ?? count[2] ?? count[3]);
  if (/듀오|\bduo\b|1\s*\+\s*1/i.test(text)) return 2;
  if (/트리오|\btrio\b/i.test(text)) return 3;
}

function whiskyAges(text) {
  return [...text.matchAll(/(?<!\d)(\d{1,2})\s*(?:년(?:산)?|y\.?\s*o\.?(?![a-z])|years?\b)/gi)]
    .map(match => Number(match[1]));
}

function sonyModelCodes(text) {
  return [...text.matchAll(/(?:wf|wh)[-\s]*\d{4}[-\s]*xm\s*\d+(?!\d)/gi)]
    .map(match => match[0].toLowerCase().replace(/[-\s]/g, ""));
}

export function matchesRequestedOptions(query, title) {
  const offeredSizes = catalogSizes(normalizeCatalogText(title));
  if (!catalogSizes(normalizeCatalogText(query)).every(size => offeredSizes.includes(size))) return false;
  const offeredModels = sonyModelCodes(title);
  if (!sonyModelCodes(query).every(model => offeredModels.includes(model))) return false;
  const ages = whiskyAges(title);
  if (!whiskyAges(query).every(age => ages.includes(age))) return false;
  const count = packCount(query);
  if (count !== undefined && (packCount(title) ?? 1) !== count) return false;
  const kinds = [/케이스|\bcase\b/i, /리필|\brefill\b/i, /코롱|\bcologne\b/i];
  return kinds.every(kind => !kind.test(query) || kind.test(title));
}
