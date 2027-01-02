export function koreanWeekStart(now = new Date()) {
  const korean = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  korean.setUTCDate(korean.getUTCDate() - ((korean.getUTCDay() + 6) % 7));
  return korean.toISOString().slice(0, 10);
}

// A release is explicit; daily snapshots and ordinary source commits never publish.
export function allowWeeklyBuild({ subject, context, currentCommit, previousCommit, previousSubject, earlierReleaseThisWeek = false, now = new Date() }) {
  const korean = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const release = `release(weekly): ${koreanWeekStart(now)}`;
  // User explicitly requested publication today (2026-10-29). This exception
  // expires with that Korean calendar day; ordinary/manual future commits stay held.
  const requestedRelease = 'release(requested): 2026-10-29';
  const scheduled = korean.getUTCDay() === 1 && korean.getUTCHours() >= 9 && subject === release;
  // A second, separate user request approves the verified four-store benefit fix.
  const requested = korean.toISOString().slice(0, 10) === '2026-10-29' &&
    [requestedRelease, 'release(requested-benefits): 2026-10-29'].includes(subject);
  const adsRequested = korean.toISOString().slice(0, 10) === '2026-10-30' && subject === 'release(requested-ads): 2026-10-30';
  const airportRequested = korean.toISOString().slice(0, 10) === '2026-10-31' && subject === 'release(requested-airport): 2026-10-31';
  const searchAdRequested = korean.toISOString().slice(0, 10) === '2026-11-01' && subject === 'release(requested-search-ad): 2026-11-01';
  const unifiedAirportRequested = korean.toISOString().slice(0, 10) === '2026-11-02' && ['release(requested-airport-all): 2026-11-02', 'release(requested-airport-font-fix): 2026-11-02'].includes(subject);
  const shoppingRequested = korean.toISOString().slice(0, 10) === "2026-11-05" && ["release(requested-shopping-seo): 2026-11-05", "release(requested-shopping-list): 2026-11-05", "release(requested-shopping-actions): 2026-11-05"].includes(subject);
  const marketShoppingRequested = korean.toISOString().slice(0,10) === '2026-11-06' && subject === 'release(requested-market-shopping): 2026-11-06';
  const internationalAdsRequested = korean.toISOString().slice(0,10) === '2026-11-06' && subject === 'release(requested-international-ads): 2026-11-06';
  const naverRequested = korean.toISOString().slice(0,10) === '2026-11-07' && subject === 'release(requested-naver-verification): 2026-11-07';
  const snippetsRequested = korean.toISOString().slice(0,10) === '2026-11-07' && subject === 'release(requested-structured-data): 2026-11-07';
  const benefitTopicsRequested = korean.toISOString().slice(0,10) === '2026-11-11' && subject === 'release(requested-benefit-topics): 2026-11-11';
  const brandDirectoryRequested = korean.toISOString().slice(0,10) === '2026-11-11' && subject === 'release(requested-brand-directory): 2026-11-11';
  const securityRequested = korean.toISOString().slice(0,10) === '2026-11-12' && subject === 'release(requested-security): 2026-11-12';
  const collectionRequested = korean.toISOString().slice(0,10) === '2026-11-13' && subject === 'release(requested-collection): 2026-11-13';
  const searchAnalyticsRequested = korean.toISOString().slice(0,10) === '2026-11-15' && subject === 'release(requested-search-analytics): 2026-11-15';
  const shoppingFactsRequested = korean.toISOString().slice(0,10) === '2026-11-16' && subject === 'release(requested-shopping-facts): 2026-11-16';
  const shoppingRoutingRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-shopping-routing): 2026-11-18';
  const analyticsReceiptRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-analytics-receipt): 2026-11-18';
  const japanTravelRequested = korean.toISOString().slice(0,10) === '2026-11-18' && ['release(requested-japan-travel): 2026-11-18', 'release(requested-japan-travel-assets-fix): 2026-11-18'].includes(subject);
  const guideLayoutRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-guide-layout): 2026-11-18';
  const japanSnippetsRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-japan-snippets): 2026-11-18';
  const yenProductsRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-yen-products): 2026-11-18';
  const koreaPricesRequested = korean.toISOString().slice(0,10) === '2026-11-18' && subject === 'release(requested-korea-prices): 2026-11-18';
  const priceSummaryRequested = korean.toISOString().slice(0,10) === '2026-11-22' && subject === 'release(requested-price-summary): 2026-11-22';
  const purchaseInfoRequested = korean.toISOString().slice(0,10) === '2026-11-23' && subject === 'release(requested-purchase-info): 2026-11-23';
  const mobileYenRequested = korean.toISOString().slice(0,10) === '2026-11-25' && ['release(requested-mobile-yen): 2026-11-25', 'release(requested-shopping-events): 2026-11-25'].includes(subject);
  const verifiedUpdatesRequested = korean.toISOString().slice(0,10) === '2026-11-27' && ['release(requested-verified-updates): 2026-11-27', 'release(requested-product-search): 2026-11-27', 'release(requested-home-prices): 2026-11-27', 'release(requested-home-readability): 2026-11-27', 'release(requested-header-seo): 2026-11-27'].includes(subject);
  const november28Requested = korean.toISOString().slice(0,10) === '2026-11-28' && ['release(requested-clinic-seo): 2026-11-28', 'release(requested-royal-comparison): 2026-11-28', 'release(requested-chanel-mail): 2026-11-28', 'release(requested-chanel-detail): 2026-11-28'].includes(subject);
  const calculatorReadyRequested = korean.toISOString().slice(0, 10) === '2026-11-29' && ['release(requested-calculator-ready): 2026-11-29', 'release(requested-home-cards): 2026-11-29', 'release(requested-home-lang): 2026-11-29', 'release(requested-guide-lang): 2026-11-29', 'release(requested-category-prices): 2026-11-29', 'release(requested-home-history): 2026-11-29'].includes(subject);
  const homeSlimAdsRequested = korean.toISOString().slice(0, 10) === '2026-11-30' && ['release(requested-home-slim-ads): 2026-11-30', 'release(requested-benefit-terms): 2026-11-30', 'release(requested-ballantines-prices): 2026-11-30', 'release(requested-benefit-banner): 2026-11-30', 'release(requested-feedback-japan): 2026-11-30', 'release(requested-review-moderation): 2026-11-30', 'release(requested-home-type): 2026-11-30', 'release(requested-search-discovery): 2026-11-30'].includes(subject);
  const featuredCompareRequested = korean.toISOString().slice(0, 10) === '2026-12-02' && ['release(requested-featured-compare): 2026-12-02', 'release(requested-stream-search): 2026-12-02', 'release(requested-autocomplete-touch): 2026-12-02', 'release(requested-mobile-offers-categories): 2026-12-02', 'release(requested-related-prices): 2026-12-02', 'release(requested-category-filters): 2026-12-02'].includes(subject);
  const searchRequested = korean.toISOString().slice(0, 10) === '2026-12-03' && ['release(requested-catalog-search): 2026-12-03', 'release(requested-offer-matching): 2026-12-03', 'release(requested-product-selection): 2026-12-03', 'release(requested-observed-search): 2026-12-03', 'release(requested-guest-prices): 2026-12-03'].includes(subject);
  const whiskyPilotRequested = korean.toISOString().slice(0, 10) === '2026-12-04' && ['release(requested-whisky-pilot): 2026-12-04', 'release(requested-liquor-sort): 2026-12-04', 'release(requested-search-volume): 2026-12-04'].includes(subject);
  const productLanguagePricesAdsRequested = korean.toISOString().slice(0, 10) === '2026-12-06' &&
    subject === 'release(requested-product-language-prices-ads): 2026-12-06';
  const releaseDay = korean.toISOString().slice(0, 10);
  const reviewedProductPricesRequested = (releaseDay === '2026-12-09' &&
    [
      'release(requested-reviewed-product-prices): 2026-12-09',
      'release(requested-estee-mobile-table): 2026-12-09',
      'release(requested-royal-mobile-table): 2026-12-09',
    ].includes(subject)) ||
    (releaseDay === '2026-12-10' && [
      'release(requested-ballantines-mobile-table): 2026-12-10',
      'release(requested-international-whisky-creed): 2026-12-10',
    ].includes(subject)) ||
    (releaseDay === '2026-12-11' && [
      'release(requested-kiehls-doson): 2026-12-11',
      'release(requested-liquor-category): 2026-12-11',
    ].includes(subject)) ||
    (releaseDay === '2026-12-13' && [
      'release(requested-shopping-layout): 2026-12-13',
      'release(requested-international-shopping): 2026-12-13',
    ].includes(subject)) ||
    (releaseDay === '2026-12-15' && [
      'release(requested-shopping-revenue): 2026-12-15',
      'release(requested-product-comparisons): 2026-12-15',
      'release(requested-comparison-guides): 2026-12-15',
      'release(requested-product-photos): 2026-12-15',
    ].includes(subject)) ||
    (releaseDay === '2026-12-16' && subject === 'release(requested-saved-search-links): 2026-12-16') ||
    (releaseDay === '2026-12-17' && subject === 'release(requested-product-auto-ads): 2026-12-17') ||
    (releaseDay === '2026-12-18' && [
      'release(requested-card-photos): 2026-12-18',
      'release(requested-flight-deals): 2026-12-18',
      'release(requested-home-shelf): 2026-12-18',
      'release(requested-category-catalog): 2026-12-18',
      'release(requested-catalog-recovery): 2026-12-18',
    ].includes(subject)) ||
    (releaseDay === '2026-12-20' && [
      'release(requested-benefit-period-photos): 2026-12-20',
      'release(requested-japan-shopping-travel): 2026-12-20',
    ].includes(subject)) ||
    (releaseDay === '2026-12-21' && subject === 'release(requested-search-model-photos): 2026-12-21') ||
    (releaseDay === '2026-12-22' && subject === 'release(requested-price-collection): 2026-12-22') ||
    (releaseDay === '2026-12-26' && subject === 'release(requested-search-alternatives): 2026-12-26') ||
    (releaseDay === '2026-12-27' && subject === 'release(requested-price-recovery): 2026-12-27') ||
    (releaseDay === '2026-12-28' && subject === 'release(requested-benefit-anchors): 2026-12-28') ||
    (releaseDay === '2026-12-28' && subject === 'release(requested-price-expansion): 2026-12-28') ||
    (releaseDay === '2026-12-28' && subject === 'release(requested-search-detail): 2026-12-28') ||
    (releaseDay === '2026-12-29' && subject === 'release(requested-multi-store): 2026-12-29') ||
    (releaseDay === '2026-12-29' && subject === 'release(requested-retailer-review): 2026-12-29') ||
    (releaseDay === '2026-12-29' && subject === 'release(requested-search-intent): 2026-12-29') ||
    (releaseDay === '2026-12-29' && subject === 'release(requested-january-benefits): 2026-12-29') ||
    (releaseDay === '2026-12-30' && subject === 'release(requested-gimhae-guide): 2026-12-30') ||
    (releaseDay === '2026-12-30' && subject === 'release(requested-search-catalog): 2026-12-30') ||
    (releaseDay === '2026-12-30' && subject === 'release(requested-related-prices): 2026-12-30') ||
    (releaseDay === '2026-12-30' && subject === 'release(requested-price-stability): 2026-12-30') ||
    (releaseDay === '2026-12-30' && subject === 'release(requested-shinsegae-compare): 2026-12-30') ||
    (releaseDay === '2026-12-31' && subject === 'release(requested-benefits-recovery): 2026-12-31') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-restore-five): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-lazy-sunday): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-manual-compare): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-price-updates): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-buy-compare): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-search-guides): 2027-01-01') ||
    (releaseDay === '2027-01-01' && subject === 'release(requested-deal-tools): 2027-01-01') ||
    (releaseDay === '2027-01-02' && subject === 'release(requested-price-expiry): 2027-01-02') ||
    (releaseDay === '2027-01-02' && subject === 'release(requested-refresh-four): 2027-01-02');
  return context === 'production' && (reviewedProductPricesRequested || productLanguagePricesAdsRequested || whiskyPilotRequested || searchRequested || featuredCompareRequested || homeSlimAdsRequested || calculatorReadyRequested || november28Requested || verifiedUpdatesRequested || mobileYenRequested || purchaseInfoRequested || priceSummaryRequested || scheduled || requested || adsRequested || airportRequested || searchAdRequested || unifiedAirportRequested || shoppingRequested || marketShoppingRequested || internationalAdsRequested || naverRequested || snippetsRequested || benefitTopicsRequested || brandDirectoryRequested || securityRequested || collectionRequested || searchAnalyticsRequested || shoppingFactsRequested || shoppingRoutingRequested || analyticsReceiptRequested || japanTravelRequested || guideLayoutRequested || japanSnippetsRequested || yenProductsRequested || koreaPricesRequested) &&
    /^[a-f0-9]{40}$/i.test(currentCommit ?? '') &&
    /^[a-f0-9]{40}$/i.test(previousCommit ?? '') && previousCommit !== currentCommit &&
    typeof previousSubject === 'string' && previousSubject !== subject && !earlierReleaseThisWeek;
}




