import { compactCatalogText, catalogSizes, catalogVariants, normalizeCatalogQuery } from "./catalog-text.mjs";
import { directoryBrands, brandNameKey } from "./brand-directory";
import { findKnownProduct } from "./catalog-query";
import { products, type Product } from "./site-data";

// Only remove dimensions shoppers may switch. Age, flanker, refill and pack remain part of the identity.
function splitSpec(query: string) {
  const text = normalizeCatalogQuery(query);
  const sizes = catalogSizes(text);
  const strengths = catalogVariants(text).filter((value: string) => !value.endsWith("년"));
  let model = text;
  for (const size of sizes) model = model.replace(size, " ");
  model = model.replace(/(?<![a-z])(?:edt|edp|parfum|extrait)(?![a-z])/g, " ").replace(/\s+/g, " ").trim();
  return { sizes, strengths, model };
}

type Family = { label: string; items: Product[] };
const families = new Map<string, Family>();
const names = new Map<string, Set<Family>>();
const labelKey = (text: string) => compactCatalogText(normalizeCatalogQuery(text));
const brandKeys = new Set(directoryBrands.flatMap(brand => [labelKey(brand.nameKo), labelKey(brand.nameEn)]));
for (const product of products) {
  const size = catalogSizes(normalizeCatalogQuery(product.volume));
  if (size.length !== 1) continue;
  const brand = directoryBrands.find(row => brandNameKey(row.nameEn) === brandNameKey(product.brand));
  const koModel = splitSpec(product.query).model;
  const id = [product.categorySlug, brandNameKey(product.brand), compactCatalogText(splitSpec(product.name).model)].join("/");
  const family = families.get(id) ?? { label: koModel, items: [] };
  families.set(id, family);
  family.items.push(product);
  const labels = [product.query, product.displayName, product.name, product.brand + " " + product.name, ...(product.aliases ?? [])];
  const koKey = compactCatalogText(koModel);
  const brandKey = brand && labelKey(brand.nameKo);
  if (brandKey && koKey.startsWith(brandKey)) labels.push(koKey.slice(brandKey.length));
  for (const label of labels) {
    const key = compactCatalogText(splitSpec(label).model);
    if (key.length < 2 || !/[a-z가-힣]/.test(key) || /^\d+(년)?$/.test(key) || brandKeys.has(key)) continue;
    if (!names.has(key)) names.set(key, new Set());
    names.get(key)!.add(family);
  }
}

function lookupFamily(query: string) {
  const spec = splitSpec(query);
  if (spec.sizes.length > 1 || spec.strengths.length > 1) return;
  const matches = names.get(compactCatalogText(spec.model));
  if (matches?.size !== 1) return;
  const family = [...matches][0];
  if (spec.strengths.length && family.items[0].categorySlug !== "perfume") return;
  return { family, spec };
}

export function findOtherSpecs(query: string) {
  const match = lookupFamily(query);
  if (!match) return [];
  const exact = findKnownProduct(query);
  return match.family.items.filter(product => {
    if (exact) return product.id !== exact.id;
    const offered = splitSpec(product.displayName + " " + product.query);
    return match.spec.sizes.some((size: string) => !catalogSizes(normalizeCatalogQuery(product.volume)).includes(size)) ||
      match.spec.strengths.some((strength: string) => !offered.strengths.includes(strength));
  });
}

export function findStrengthChoices(query: string) {
  const match = lookupFamily(query);
  if (!match || match.family.items[0].categorySlug !== "perfume") return [];
  const options = match.family.items.filter(product =>
    (!match.spec.sizes.length || match.spec.sizes.includes(normalizeCatalogQuery(product.volume))) &&
    (!match.spec.strengths.length || splitSpec(product.displayName).strengths.includes(match.spec.strengths[0])));
  // The unverified 75ml EDT page is a size guide. Put confirmed products first.
  return options.length > 1 ? options.sort((a, b) => Number(a.id === "p9") - Number(b.id === "p9")) : [];
}

export function collectionRequestQuery(input: string) {
  if (input.length > 100 || !/^[\p{L}\p{N} .,'’+\-×*]+$/u.test(input) ||
      /\d[\s.-]*\d(?:[\s.-]*\d){6,}|[a-z]{2,}\.[a-z]{2,}/i.test(input) || findKnownProduct(input)) return;
  const { model, sizes, strengths } = splitSpec(input);
  const modelKey = compactCatalogText(model);
  if (!/[a-z가-힣]{2}/i.test(modelKey) || brandKeys.has(modelKey) || /^\d+년$/.test(modelKey)) return;
  // Also accept named models and textual options, such as a colour or refill.
  if (!sizes.length && !strengths.length && !/\d/.test(model) && model.split(" ").length < 2 &&
      ![...brandKeys].some(brand => modelKey.startsWith(brand) && modelKey.length >= brand.length + 2)) return;
  const match = lookupFamily(input);
  if (match) return [match.family.label, ...strengths, ...sizes].filter(Boolean).join(" ").replaceAll("∙", ".");
  return normalizeCatalogQuery(input).replaceAll("∙", ".");
}
