import { findKnownProduct, manualAliases, normalizeCatalogText } from "./catalog-query";
import { brandLandings } from "@/lib/seo-content";
import { categories, featureSearches, products } from "@/lib/site-data";

export type SearchSuggestion = {
  type: "product" | "brand" | "category" | "popular_query";
  label: string;
  value: string;
  slug?: string;
  brand?: string;
  productId?: string;
  category?: string;
  volume?: string;
  aliases?: string[];
};

export function buildSearchSuggestions(): SearchSuggestion[] {
  const productSuggestions: SearchSuggestion[] = products.map((product) => {
    const aliases = [
      product.displayName,
      product.query,
      product.brand,
      product.name,
      product.volume,
      ...product.searchTerms,
      ...(product.aliases ?? []),
      ...manualAliases.filter(alias => alias.targetId === product.slug)
        .flatMap(alias => [alias.canonical, ...alias.aliases]),
    ];

    return {
      type: "product",
      label: product.displayName,
      value: product.query,
      slug: product.slug,
      brand: product.brand,
      productId: product.id,
      category: product.categorySlug,
      volume: product.volume,
      aliases,
    };
  });
  const brandSuggestions: SearchSuggestion[] = brandLandings.map((brand) => ({
    type: "brand",
    label: `${brand.nameKo} ${brand.nameEn ?? ""}`.trim(),
    value: brand.nameEn ?? brand.nameKo,
    slug: brand.slug,
    aliases: [brand.nameKo, brand.nameEn ?? "", brand.slug],
  }));
  const categorySuggestions: SearchSuggestion[] = categories.map((category) => ({
    type: "category",
    label: category.name,
    value: category.name,
    slug: category.slug,
    category: category.slug,
    aliases: [category.name, category.headline, ...category.keywords],
  }));
  const popularSuggestions: SearchSuggestion[] = featureSearches.map((searchText) => ({
    type: "popular_query",
    label: searchText,
    value: searchText,
    aliases: [searchText],
  }));

  return [...productSuggestions, ...brandSuggestions, ...categorySuggestions, ...popularSuggestions];
}

const initialLetters = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const suggestionIndex = buildSearchSuggestions().map(suggestion => {
  const names = [suggestion.label, suggestion.value, ...(suggestion.aliases ?? [])];
  const keys = [...new Set(names.map(name => normalizeCatalogText(name).replaceAll(" ", "")))];
  const initials = names.map(name => name.replace(/[가-힣]/g, syllable =>
    initialLetters[Math.floor((syllable.charCodeAt(0) - 0xac00) / 588)]).replace(/\s+/g, ""));
  return { suggestion, keys, initials };
});

// A spelling suggestion never establishes a price match.
function oneLetterOff(a: string, b: string) {
  if (a.length < 3 || b.length < 3 || Math.abs(a.length - b.length) > 1) return false;
  if (a.match(/\d+/g)?.join("|") !== b.match(/\d+/g)?.join("|")) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function getSearchSuggestions(input: string, limit = 8) {
  const normalized = normalizeCatalogText(input);
  const key = normalized.replaceAll(" ", "");
  const words = normalized.split(" ");
  const size = words.find(word => /^\d+(?:∙\d+)?(?:ml|g|정|포|개)$/.test(word));
  const description = words.filter(word => word !== size).join("");
  if (!key) return suggestionIndex.map(entry => entry.suggestion)
    .filter(item => item.type === "popular_query" || item.type === "brand").slice(0, limit);
  const product = findKnownProduct(input);
  const consonants = input.trim().replace(/\s+/g, "");
  const initialsQuery = /^[ㄱ-ㅎ]{2,}$/.test(consonants);
  return suggestionIndex.map(({ suggestion, keys, initials }) => {
    let score = 0;
    if (product && suggestion.productId === product.id) score = 120;
    else if (keys.includes(key)) score = suggestion.type === "brand" || suggestion.type === "category" ? 115 : 100;
    else if (keys.some(name => name.startsWith(key))) score = 70;
    else if (keys.some(name => name.includes(key))) score = 40;
    else if (suggestion.type === "product" && words.length > 1 &&
      (words.every(word => keys.includes(word)) ||
        (size && normalizeCatalogText(suggestion.volume ?? "") === size && keys.includes(description)))) score = 38;
    else if (initialsQuery && initials.some(name => name.includes(consonants))) score = 35;
    else if (keys.some(name => oneLetterOff(key, name))) score = 20;
    return { suggestion, score };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit).map(item => item.suggestion);
}
