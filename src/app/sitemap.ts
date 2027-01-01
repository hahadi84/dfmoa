import { shoppingPaths } from "@/lib/international";
import { FLIGHTS_PATH, FLIGHTS_UPDATED } from "@/lib/japan-flights";
import { destinationsPath, destinationsUpdated } from "@/lib/japan-destinations";
import { airlineEvents } from "@/lib/airline-events";
import { jaGimhaePickup, stationStatusCheckedAt } from "@/lib/busan-guides";
import type { MetadataRoute } from "next";
import { countryGuides, COUNTRY_GUIDANCE_CHECKED } from "@/lib/english-country-guides";
import { EN_INCHEON_PICKUP_CHECKED, internationalProductIds, INTERNATIONAL_UPDATED, productLanguagePaths } from "@/lib/international";
import { lastPriceObservation, latest } from "@/lib/sitemap-dates";
import { benefitReports } from "@/lib/benefit-report-generator";
import benefits from "../../data/content/benefit-latest.json";
import { januaryGuide } from "@/lib/january-2027";
import { airportGuides, brandLandings, comparePages, monthlyDealReports } from "@/lib/seo-content";
import { SITE_OPERATOR } from "@/lib/site-operator";
import { categories, guides, products } from "@/lib/site-data";
import { preservedPages } from "@/lib/preserved-pages";
import { readPriceSnapshotsByProductId } from "@/lib/static-price-snapshots";
import yenRate from '../../data/content/yen-rate.json';
import { carePath, locales as careLocales, topics as careTopics } from "@/lib/japan-care";

const SITE_URL = SITE_OPERATOR.serviceUrl;
// Actual date of the title/content revision; never substitute the build clock.
const SEO_UPDATED_AT = "2026-10-25T00:00:00+09:00";
const SEARCH_LANDINGS_UPDATED = "2026-12-29T21:52:25+09:00";
const PRODUCT_COMPARISON_UPDATED = "2026-12-15T09:38:00+09:00";
// The localized home and product templates shipped together, independently of Korean copy.
const INTERNATIONAL_SHOPPING_UPDATED = "2026-12-13T10:56:32+09:00";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages = [
    "",
    "/about",
    ...["en","ja","zh"].flatMap(locale => Object.values(shoppingPaths).map(path => `/${locale}${path}`)),
    "/en",
    "/en/guide/incheon-duty-free-pickup",
    "/en/compare",
    "/en/privacy",
    "/en/travelers",
    ...countryGuides.map(guide => `/en/guide/${guide.slug}`),
    ...["ja", "zh"].flatMap(locale => [`/${locale}`, `/${locale}/compare`, `/${locale}/privacy`, `/${locale}/guide/incheon-duty-free-pickup`]),
    "/airport",
    FLIGHTS_PATH,
    destinationsPath,
    "/flight-deals",
    "/best-seller-examples",
    "/benefits",
    "/benefits/discounts",
    "/benefits/points",
    "/benefit-reports",
    "/brand",
    "/category",
    "/deals",
    "/japan", ...careLocales.flatMap(locale => [carePath(locale), ...careTopics.map(topic => carePath(locale,topic.slug))]),
    "/faq",
    "/privacy",
    "/terms",
    "/contact",
    "/editorial-policy",
    "/data-source-policy",
    "/advertising-policy",
  ];
  const categoryPages = categories.map((category) => `/category/${category.slug}`);
  const guidePages = guides.map((guide) => `/guide/${guide.slug}`);
  const productPages = products.map((product) => `/product/${product.slug}`);
  const englishProductPages = products.filter(product => internationalProductIds.includes(product.id)).map(product => `/en/product/${product.slug}`);
  const translatedProductPages = ["ja", "zh"].flatMap(locale => products.filter(product => internationalProductIds.includes(product.id)).map(product => `/${locale}/product/${product.slug}`));
  const benefitReportPages = benefitReports.map((report) => `/benefit-reports/${report.slug}`);
  const brandPages = brandLandings.map((brand) => `/brand/${brand.slug}`);
  const airportPages = airportGuides.map((airport) => `/airport/${airport.slug}`);
  const monthlyDealPages = monthlyDealReports.map((report) => `/deals/${report.slug}`);
  const comparePagePaths = comparePages.filter((page) => !page.noindex).map((page) => `/compare/${page.slug}`);

  const modified = new Map<string, string>([
    ...guides.filter(guide => guide.updatedAt).map(guide => [`/guide/${guide.slug}`, guide.updatedAt!] as [string, string]),
    ...benefitReports.map(report => [`/benefit-reports/${report.slug}`, report.updatedAt] as [string, string]),
    ...monthlyDealReports.map(report => [`/deals/${report.slug}`, report.updatedAt] as [string, string]),
    ...staticPages.filter(path => path.startsWith("/japan/clinics")).map(path => [path,"2026-11-28"] as [string,string]),
    [FLIGHTS_PATH, latest([FLIGHTS_UPDATED, destinationsUpdated])],
    [destinationsPath, destinationsUpdated],
    ["/flight-deals", latest([FLIGHTS_UPDATED, ...airlineEvents.map(event => event.checked)])],
    ["/japan", latest([yenRate.date, "2026-12-20"])],
    ["/airport", "2026-12-18"],
    ['/deals', monthlyDealReports[0].updatedAt],
    ["/benefits", latest([benefits.checkedAt, januaryGuide.updatedAt])],
    ['/benefit-reports', benefitReports[0].updatedAt],
  ]);
  const snapshots = readPriceSnapshotsByProductId(products);
  const priceDates = new Map<string, string>();
  for (const product of products) {
    const observedAt = lastPriceObservation(snapshots[product.id]);
    priceDates.set(product.id, observedAt);
    const comparisonRevision = ["beauty", "perfume", "liquor"].includes(product.categorySlug) ? PRODUCT_COMPARISON_UPDATED : "";
    modified.set(`/product/${product.slug}`, latest([SEO_UPDATED_AT, comparisonRevision, product.contentUpdatedAt, observedAt]));
  }
  const productDate = (id: string) => {
    const product = products.find(item => item.id === id);
    return product ? modified.get(`/product/${product.slug}`) ?? "" : "";
  };
  const searchLandingDate = latest([SEARCH_LANDINGS_UPDATED, ...priceDates.values()]);
  modified.set("", searchLandingDate);
  modified.set("/price-compare", searchLandingDate);
  modified.set("/deals", latest([SEO_UPDATED_AT, ...monthlyDealReports.map(report => report.updatedAt)]));
  for (const category of categories) {
    modified.set(`/category/${category.slug}`, latest(products.filter(product => product.categorySlug === category.slug).map(product => productDate(product.id))));
  }
  for (const brand of brandLandings) {
    modified.set(`/brand/${brand.slug}`, latest(brand.representativeProductIds.map(productDate)));
  }
  for (const path of staticPages.filter(path => /^\/(en|ja|zh)\//.test(path))) modified.set(path, INTERNATIONAL_UPDATED);
  const stationRevision = `${stationStatusCheckedAt}T00:00:00+09:00`;
  const internationalHomeDate = latest([INTERNATIONAL_SHOPPING_UPDATED, stationRevision, ...internationalProductIds.map(id => priceDates.get(id))]);
  for (const path of ["/en/travelers", ...countryGuides.map(guide => `/en/guide/${guide.slug}`)]) modified.set(path, COUNTRY_GUIDANCE_CHECKED);
  for (const locale of ["en", "ja", "zh"]) {
    const updated = "2026-11-05T00:00:00+09:00";
    modified.set(`/${locale}`, internationalHomeDate);
    for (const guide of Object.values(shoppingPaths)) modified.set(`/${locale}${guide}`, updated);
    const shoppingRevision = "2026-11-06T00:00:00+09:00";
    for (const route of [shoppingPaths.list, shoppingPaths.station]) modified.set(`/${locale}${route}`, stationRevision);
    modified.set(`/${locale}${shoppingPaths.gifts}`, shoppingRevision);
  }
  modified.set("/en/guide/incheon-duty-free-pickup", `${EN_INCHEON_PICKUP_CHECKED}T00:00:00+09:00`);
  for (const airport of airportGuides) {
    if (airport.publishedAt) modified.set(`/airport/${airport.slug}`, `${airport.updatedAt}T00:00:00+09:00`);
  }
  modified.set(`/ja${shoppingPaths.airport}`, `${jaGimhaePickup.updatedAt}T00:00:00+09:00`);
  const productAlternates = new Map<string, Record<string, string>>();
  for (const product of products.filter(item => internationalProductIds.includes(item.id))) {
    const paths = productLanguagePaths(`/product/${product.slug}`);
    const languages = Object.fromEntries(Object.entries(paths).map(([lang, path]) => [lang, SITE_URL + path]));
    for (const path of Object.values(paths)) {
      productAlternates.set(path, languages);
      if (path !== paths.ko) {
        modified.set(path, latest([INTERNATIONAL_SHOPPING_UPDATED, priceDates.get(product.id)]));
      }
    }
  }
  return [...new Set([
    ...preservedPages.map((page) => page.path),
    ...staticPages,
    ...categoryPages,
    ...guidePages,
    ...productPages,
    ...englishProductPages,
    ...translatedProductPages,
    ...benefitReportPages,
    ...brandPages,
    ...airportPages,
    ...monthlyDealPages,
    ...comparePagePaths,
  ])].map((path) => ({
    url: `${SITE_URL}${path}`,
    ...(productAlternates.has(path) ? { alternates: { languages: productAlternates.get(path)! } } : {}),
    ...(modified.get(path) ? { lastModified: new Date(modified.get(path)!) } : {}),
    changeFrequency:
      path.startsWith("/product") || path.startsWith("/benefit-reports") || path.startsWith("/deals") || path === "/flight-deals"
        ? "weekly"
        : "monthly",
    priority:
      path === ""
        ? 1
        : path.startsWith("/category") || path === "/flight-deals" ||
            path.startsWith("/benefit-reports") ||
            path.startsWith("/brand") ||
            path.startsWith("/airport")
          ? 0.8
          : 0.6,
  }));
}
